/**
 * CRDT Service — slim orchestrator that delegates to extracted sub-modules.
 *
 * Lift note (CRDT Cut 1): adapted verbatim from
 * src/realtime-fanout/crdt-service.ts (gateway origin). Logic-changes
 * vs. the gateway original are isolated to the constructor wiring:
 *
 *   - The `(messageRouter, logger, metricsCollector, redisClient,
 *     dynamoClient)` positional ctor is replaced with a single
 *     options-bag ctor that takes the three stores
 *     (`snapshotStore`, `metadataStore`, `hotCache`) and a
 *     `MessageRouterContract`. Gateway-specific AWS-SDK / Redis client
 *     wiring is gone — the adapters own that.
 *   - The `enforceChannelPermission` import (which lives in the
 *     gateway's authz middleware) becomes an optional `authz` hook on
 *     the options bag. Defaults to a permissive pass-through so the
 *     lifted module is usable in tests / zero-config consumers.
 *   - `ErrorCodes` / `createErrorResponse` from gateway/utils are
 *     inlined as minimal constants so the lifted module has no
 *     gateway-source imports.
 *
 * Everything else — handleAction dispatch, hydration flow, R2 bug #7
 * remote-update buffering, operation coalescer, periodic snapshot sweep,
 * shutdown — is preserved verbatim.
 */
import * as Y from 'yjs';
import DocumentMetadataService from './DocumentMetadataService';
import SnapshotManager from './SnapshotManager';
import AwarenessCoalescer from './AwarenessCoalescer';
import AwarenessLedger from './AwarenessLedger';
import DocumentPresenceService from './DocumentPresenceService';
import IdleEvictionManager from './IdleEvictionManager';
import type { HotCache, SnapshotStore } from './stores/SnapshotStore';
import type { MetadataStore } from './stores/MetadataStore';
import type { MessageRouterContract } from './stores/MessageRouterContract';
interface ChannelState {
    ydoc: Y.Doc;
    operationsSinceSnapshot: number;
    subscriberCount: number;
    hydrated: boolean;
}
export interface OrchestratorMessageRouter extends MessageRouterContract {
    /** Explicit false rejects admission; void preserves legacy router compatibility. */
    subscribeToChannel?(clientId: string, channel: string): Promise<boolean | void> | boolean | void;
    unsubscribeFromChannel?(clientId: string, channel: string): Promise<void> | void;
    sendToClient?(clientId: string, message: any): void;
}
export type CRDTDocumentAction = 'read' | 'update' | 'save' | 'restore' | 'metadata' | 'create' | 'delete' | 'seed' | 'awareness';
export interface CRDTServiceOpts {
    messageRouter: OrchestratorMessageRouter;
    snapshotStore: SnapshotStore;
    metadataStore: MetadataStore;
    hotCache?: HotCache | null;
    logger: any;
    metricsCollector?: any;
    /**
     * Document authz hook: true if the client may perform `action` on the
     * document channel (`doc:<id>`; '' for a `create` with no channel).
     * REQUIRED since 0.146.0 — the service refuses to start without it
     * (before, it defaulted to allowing everything). Pass
     * `insecureAllowAll: true` instead for a single-user demo.
     *
     * The router's channel check runs too (the host's `attachRealtime({
     * authorize })`): `subscribe` for reads, `publish` for writes. Both must
     * pass.
     */
    authz?: (clientId: string, channel: string, service: CRDTService, action: CRDTDocumentAction) => boolean | Promise<boolean>;
    /**
     * 0.146.0: start without an `authz` hook, allowing every document action
     * the router's channel check allows. For local demos only; never in a
     * deployment with more than one user. 0.147.0: logs one warning and
     * throws when NODE_ENV=production.
     */
    insecureAllowAll?: boolean;
    /**
     * 0.146.0: where `createDocument` publishes the `doc.created` activity
     * event, or null for nowhere (the default). Before 0.146.0 it went to
     * `activity:broadcast`, so every subscriber of that channel learned every
     * tenant's new document titles.
     */
    activityChannelFor?: (doc: {
        documentId: string;
        title: string;
        createdBy: string;
    }) => string | null;
    /**
     * 0.165.0: somebody edited a document. Called once for each update that
     * changed it (a client that reconnects and sends what the server already
     * has edits nothing), after it is applied, with the context the client's
     * connection was admitted with. It is how a host writes down who worked on
     * a document and when, without asking the client. `transaction` is Yjs's
     * account of what changed; read it before the hook returns or awaits.
     *
     * Typing sends many updates a second, so a host that keeps a record groups
     * them. Fire-and-forget: a failing hook is logged and never fails the edit.
     */
    onDocumentEdited?: (edit: {
        channel: string;
        clientId: string;
        context: Record<string, unknown> | null;
        transaction: Y.Transaction;
    }) => void | Promise<void>;
    /**
     * A document was created inside a conversation.
     *
     * Fired only when the new document carries a `channel` binding, and only
     * after the document exists — the consumer's job is to announce it in that
     * conversation, and announcing something that failed to be created is
     * worse than not announcing it.
     *
     * Fire-and-forget: a failing hook is logged and never fails the creation.
     * The document is the thing that matters; the message about it is not.
     */
    onDocumentCreated?: (doc: {
        documentId: string;
        title: string;
        channel: string;
        createdBy: string;
        createdByName?: string | null;
        icon?: string;
    }) => void | Promise<void>;
}
declare class CRDTService {
    messageRouter: OrchestratorMessageRouter;
    logger: any;
    metricsCollector: any;
    channelStates: Map<string, ChannelState>;
    pendingRemoteUpdates: Map<string, Uint8Array[]>;
    PENDING_REMOTE_UPDATES_CAP: number;
    operationCoalescer: any;
    metadataService: DocumentMetadataService;
    snapshotManager: SnapshotManager;
    awarenessCoalescer: AwarenessCoalescer;
    /** Who announced which awareness ids where — so the gateway can say goodbye for a connection that could not. */
    awarenessLedger: AwarenessLedger;
    presenceService: DocumentPresenceService;
    evictionManager: IdleEvictionManager;
    _evictionCallback: (channel: string) => Promise<void>;
    private hydration;
    private readonly _snapshotSweep;
    private _authz;
    private _onDocumentEdited;
    private seedOperations;
    private _onDocumentCreated;
    constructor(opts: CRDTServiceOpts);
    _applyRemoteUpdate(channel: string, state: ChannelState, updateBytes: Uint8Array): void;
    _bufferRemoteUpdate(channel: string, updateBytes: Uint8Array): void;
    _drainPendingRemoteUpdates(channel: string, state: ChannelState): number;
    /**
     * Invoke the `onDocumentCreated` tap. Sync throws are caught, rejected
     * promises are .catch-ed, and neither reaches the creation path.
     */
    _announceDocument(doc: any): void;
    /**
     * The document hook, then the router's channel check (0.146.0): a read
     * asks `subscribe`, every other action `publish`. A throwing hook refuses.
     * `report` false asks silently (filters, recipient checks).
     */
    private authorize;
    /**
     * Announce a document lifecycle event to the connections that may read
     * that document (0.146.0) — never to every socket. A router that cannot
     * scope a broadcast gets nothing sent (fail closed).
     */
    private _broadcastDocumentEvent;
    private _warnedUnscoped;
    /** Single-owner idempotent seed. Caller supplies a schema-validated binary Yjs document, never Markdown reconstruction. */
    seedDocument(clientId: string, input: {
        channel: string;
        snapshot: string;
        sourceRevision: string;
        title?: string;
        type?: string;
    }): Promise<{
        sourceRevision: string;
        alreadySeeded: boolean;
    }>;
    handleAction(clientId: string, action: string, data: any): Promise<void>;
    handleCopyDocument(clientId: string, data: any): Promise<void>;
    private ensureHydratedState;
    handleSubscribe(clientId: string, { channel }: {
        channel: string;
    }): Promise<void>;
    /** Tell the host who edited the document. What it does with it never delays or fails the edit. */
    private documentEdited;
    handleUpdate(clientId: string, { channel, update, updateId }: {
        channel: string;
        update: string;
        updateId?: string;
    }): Promise<void>;
    handleUnsubscribe(clientId: string, { channel }: {
        channel: string;
    }): Promise<void>;
    handleGetSnapshot(clientId: string, { channel }: {
        channel: string;
    }): Promise<void>;
    handleAwareness(clientId: string, { channel, update, idle, mode }: {
        channel: string;
        update: string;
        idle?: boolean;
        mode?: string;
    }): Promise<void>;
    handleDisconnect(clientId: string): Promise<void>;
    onClientDisconnect(clientId: string): Promise<void>;
    _broadcastCoalescedOps(channel: string, items: any[]): Promise<void>;
    _writePeriodicSnapshots(): Promise<void>;
    _validateChannel(channel: any): boolean;
    _requireAuth(clientId: string, actionName: string): boolean;
    sendToClient(clientId: string, message: any): void;
    sendError(clientId: string, message: string, errorCode?: any): void;
    shutdown(): Promise<void>;
    getStats(): Record<string, number>;
}
export default CRDTService;
export { CRDTService };
//# sourceMappingURL=CRDTService.d.ts.map