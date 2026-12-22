import type { FeatureManifest } from '../feature-manifest/types';
import { type CapabilityProvider } from './composition';
import { type RealtimeCleanup } from './compositionLifecycle';
import type { WsHandlerHandle, WsHandlerOptions, WsHandlerStats, WsService } from '../server-ws/types';
import { type ChannelAuthorize, type ChannelAuthorizeBatch, type ClientMessageFilter, type FeaturePlugin, type RealtimeRouter, type RouterLogger } from './router';
import type { ChatService } from '../chat/ChatService';
import type { NotificationService } from '../notification/NotificationService';
import type { CallService } from '../call/CallService';
import type { PipelineWsRouter } from '../pipeline/PipelineWsRouter';
import type { PipelineBusEnvelope } from '../pipeline/types';
import { type FeaturePrincipal, type PrincipalRevalidation } from './authority/principal';
import { type AuthorityCacheOptions, type AuthorityCacheStats, type AuthorityVerdictCache } from './authority/verdictCache';
/** Everything a feature's factory receives. */
export interface FeatureContext {
    /** The shared router — Local by default, swappable via attach opts. */
    router: RealtimeRouter;
    /** Logger shared by the whole attachment. */
    logger: RouterLogger;
    /**
     * 0.116: the connection's principal, asked fresh — present when
     * `attachRealtime({ principal })` is set. A feature that makes its own
     * admission decision (calls, notifications) gates it on this before and
     * after its own I/O.
     */
    principal?: FeaturePrincipal;
    /** A service by manifest identity or wire alias. Declared dependencies are already constructed. */
    service?: (name: string) => unknown;
    /** Register a partially acquired resource synchronously during create(). Runs after service shutdown. */
    onCleanup?: (cleanup: RealtimeCleanup) => void;
    /**
     * 0.147.0: `attachRealtime({ insecureAllowAll: true })` — the local-development
     * opt-out, already accepted (and warned about) once. A feature whose own
     * hook is missing may start anyway when this is true.
     */
    insecureAllowAll?: boolean;
}
/** A pluggable realtime capability: manifest + service factory. */
export interface RealtimeFeature {
    manifest: FeatureManifest;
    /**
     * Wire routing key — the `service` field clients put on their frames.
     * Defaults to `manifest.name`; set explicitly when the two differ
     * (the CRDT feature's manifest identity is 'document-sharing' but every
     * client hook addresses `service: 'crdt'`).
     */
    serviceName?: string;
    /** Instantiate the feature's WS service against the shared context. */
    create(ctx: FeatureContext): WsService;
}
/** Identity helper — exists so feature definitions type-check at the site. */
export declare function defineFeature(feature: RealtimeFeature): RealtimeFeature;
export declare function chat(opts?: Omit<import('../chat/ChatService').ChatServiceOpts, 'messageRouter' | 'logger' | 'chatStore'> & {
    /** @deprecated use `chatStore` — kept for backwards compatibility. */
    store?: import('../chat/ChatStore').ChatStore;
    chatStore?: import('../chat/ChatStore').ChatStore;
}): RealtimeFeature;
export declare function presence(opts?: import('../presence/types').PresenceConfig): RealtimeFeature;
export declare function cursor(opts?: import('../cursor/types').CursorConfig): RealtimeFeature;
export declare function reactions(opts?: import('../reactions/types').ReactionConfig): RealtimeFeature;
/**
 * The activity feed. Secure by default (0.107): clients cannot `publish`
 * (`allowClientPublish`), connections are not auto-subscribed to the
 * tenant-blind `activity:broadcast` (`autoSubscribeBroadcast`), and
 * `getHistory` is answered only when the router's `checkChannel` admits a
 * `subscribe` of that channel — a router without `checkChannel` gets no
 * history. The server produces events with
 * `handle.services.activity.publish(channel, event)`, which writes that
 * channel's history and delivers `{ type: 'activity:event', channel, payload }`.
 */
export declare function activity(opts?: {
    historyStore?: import('../activity/ActivityHistoryStore').ActivityHistoryStore;
    config?: import('../activity/types').ActivityEventConfig;
    /** Shorthand for `config.allowClientPublish`. Default false. */
    allowClientPublish?: boolean;
    /** Shorthand for `config.autoSubscribeBroadcast`. Default false. */
    autoSubscribeBroadcast?: boolean;
}): RealtimeFeature;
export declare function social(opts?: import('../social/types').SocialConfig): RealtimeFeature;
export declare function calls(opts?: {
    stateStore?: import('../call/CallStateStore').CallStateStore;
    config?: import('../call/types').CallConfig;
    /**
     * Refuse a lobby this connection may not use. Called with the gateway
     * `auth` result of the sender (`{ userId, …whatever your resolver
     * returned }`) and the frame's `lobbyName`, for every call frame that
     * names one. Return false and the frame is refused with an error, before
     * any routing. A tenant-scoped host checks the prefix:
     * `(auth, lobby) => lobby.startsWith(`${auth.org}:`)`. Runs after
     * `config.authorize` (both must pass). 0.147.0: `calls()` throws at
     * startup unless one of `lobbyGuard` or `config.authorize` is given (or
     * `insecureAllowAll`, local development only).
     */
    lobbyGuard?: (auth: import('../server-ws/types').WsAuthContext, lobbyName: string) => boolean;
    /**
     * How long a call waits for someone whose socket dropped before it ends
     * (the rejoin grace). Default 30 s; 0 ends it at the drop.
     */
    rejoinGraceMs?: number;
    /**
     * Let an `invite` with no `targetUserIds` through. Default false: such an
     * invite is broadcast to every connected socket (every tenant's), so it
     * is refused with `{ type: 'error', service: 'call', code:
     * 'untargeted-invite', … }`. Room walk-ins (`room:` / `<tenant>:room:`
     * lobbies) and document-call invites are never refused.
     */
    allowUntargetedInvites?: boolean;
    /**
     * Cross-node pub/sub for call departures (`CallServiceOptions.crossNodePubSub`).
     * With more than one gateway node, a socket dropping on one node tells
     * the call's participants on the others (`user-status: left` / `ended`).
     * Single process: leave unset. It relays departures only — it is not a
     * cross-node router; rings and frames still need a router that reaches
     * every node (`attachRealtime({ router })`).
     */
    crossNodePubSub?: import('../call/types').CallCrossNodePubSub;
    /**
     * 0.116: an `invite` must name the connection's AUTHENTICATED user as
     * `callerId` (the router's `getUserIdForClient`, i.e. the `auth` context's
     * `userId`). Default true: before it, the library trusted `callerId` on
     * invite, so a client could ring as someone else and own the call (its
     * stop rights included). A connection without an authenticated user
     * cannot invite. `false` restores the old trust (anonymous demos only).
     */
    verifyCaller?: boolean;
    /**
     * 0.116: refuse every invite with no targets that would be broadcast —
     * room walk-ins included (see `CallConfig.refuseEmptyTargets`). Default
     * true unless `allowUntargetedInvites` is true. A host whose room
     * walk-ins rely on the untargeted broadcast passes `false`.
     */
    refuseEmptyTargets?: boolean;
}): RealtimeFeature;
export declare function ingest(opts?: import('../ingest/types').IngestConfig): RealtimeFeature;
/**
 * Pipeline run events. Clients subscribe `pipeline:run:<id>`; the cross-run
 * firehoses (`pipeline:all`, `pipeline:approvals`) are refused unless enabled
 * with `firehoses` (0.107). `channelFor(wire, { clientId, runId, userContext })`
 * maps a wire channel to the router channel actually subscribed (a tenant
 * partition), which the router's `authorize` then judges; producers emit to
 * that router channel through `handle.services.pipeline.emitEvent`.
 */
export declare function pipeline(opts?: import('../pipeline/types').PipelineConfig): RealtimeFeature;
/**
 * The work-graph stream behind `useWorkGraph` (0.108). Clients subscribe a
 * person-day from a snapshot cursor; `channelFor(scope, ctx)` maps it to a
 * router channel (absent or null refuses — default deny, no firehose) which
 * the router's `authorize` judges. Server-publish only: the host calls
 * `handle.services['work-graph'].publish(channel, change)` and its
 * `source.frames(sub, trigger)` computes each subscriber's own deltas from
 * that subscriber's cursor. See `WorkGraphStreamService`.
 */
export declare function workGraph(opts?: import('../work-graph/streamService').WorkGraphStreamConfig): RealtimeFeature;
export declare function typedDocuments(opts?: import('../typed-documents/types').DocumentEventsConfig): RealtimeFeature;
export declare function rooms(opts?: {
    stateStore?: import('../room/RoomStateStore').RoomStateStore;
    config?: import('../room/types').RoomConfig;
    metrics?: import('../room/types').RoomMetricsHooks;
}): RealtimeFeature;
export declare function notifications(opts?: {
    /** Any `NotificationStore` (0.147): `RedisNotificationStore`, `InMemoryNotificationStore`, or your own. */
    store?: import('../notification/NotificationStore').NotificationStore;
    redisClient?: import('../notification/RedisNotificationStore').NotificationRedisClient | null;
    authorize?: import('../notification/NotificationService').NotificationServiceOpts['authorize'];
    /** 0.118: fresh per-delivery read admission (see NotificationServiceOpts.admit). */
    admit?: import('../notification/NotificationService').NotificationServiceOpts['admit'];
    /** 0.118: replay the unread inbox to each new connection, once, through `admit`. */
    replayOnConnect?: boolean;
}): RealtimeFeature;
export declare function fileUploads(opts?: {
    blobStore?: import('../fileupload/FileBlobStore').FileBlobStore;
    metadataStore?: import('../fileupload/FileUploadService').FileUploadMetadataStore;
    publicBaseUrl?: string;
    maxBytes?: number;
    authz?: import('../fileupload/FileUploadService').FileUploadServiceOptions['authz'];
}): RealtimeFeature;
/**
 * Collaborative documents (the `crdt` wire service). 0.146.0: `authz` is
 * required — attaching without it throws at startup — unless
 * `insecureAllowAll` says this is a single-user demo. Every action also asks
 * the router's channel check (`authorize`): `subscribe` for reads, `publish`
 * for writes.
 */
export declare function collabDocs(opts?: {
    snapshotStore?: import('./stores/SnapshotStore').SnapshotStore;
    metadataStore?: import('./stores/MetadataStore').MetadataStore;
    hotCache?: import('./stores/SnapshotStore').HotCache | null;
    authz?: import('./CRDTService').CRDTServiceOpts['authz'];
    /** 0.165.0: who edited a document, for each update that changed it. */
    onDocumentEdited?: import('./CRDTService').CRDTServiceOpts['onDocumentEdited'];
    /** 0.146.0: start with no `authz` (single-user demos only). */
    insecureAllowAll?: boolean;
    /** 0.146.0: where `doc.created` activity goes; default nowhere. */
    activityChannelFor?: import('./CRDTService').CRDTServiceOpts['activityChannelFor'];
}): RealtimeFeature;
export interface AttachRealtimeOptions extends Omit<WsHandlerOptions, 'services' | 'server'> {
    /** The capabilities to attach. Built-ins and defineFeature() results mix freely. */
    features: RealtimeFeature[];
    /** Explicit adapter guarantees checked before construction; not live availability. */
    capabilityProviders?: readonly CapabilityProvider[];
    /**
     * Channel authz for the local router — every feature asks it before a subscribe, a read or a write. See `ChannelAuthorize` for the kinds and the channel names it receives.
     * 0.147.0: required with the local router (attaching without it throws) unless `insecureAllowAll` is true.
     */
    authorize?: ChannelAuthorize;
    /** Last-mile direct/broadcast/channel delivery filtering for the local router. */
    filterClientMessage?: ClientMessageFilter;
    /** Lifecycle plugins (connect/disconnect/message observers). */
    plugins?: FeaturePlugin[];
    /** Shared logger; defaults to silent. */
    logger?: RouterLogger;
    /**
     * 0.109, opt-in: share one sender-side `publish` decision per (client,
     * channel) per operation scope while younger than this many ms. The host
     * must revoke on observed revocations (`revokePublishProofs`). See the
     * P1-P5 contract in `authorityScope.ts`. Ignored with a custom `router`
     * (pass it to that router).
     */
    publishProofMaxAgeMs?: number;
    /**
     * Swap the transport. When provided, `authorize`/`filterClientMessage`/`plugins` are the
     * custom router's responsibility and are ignored here.
     */
    router?: RealtimeRouter & {
        _setHandle?: (h: WsHandlerHandle) => void;
        onClientConnect?: (id: string, ctx: import('../server-ws/types').WsAuthContext) => Promise<void> | void;
        shutdown?: () => Promise<void> | void;
    };
    /**
     * 0.116, opt-in: principal revalidation. `revalidate(ctx)` reads the
     * host's directory (epoch, grants, actor) and refuses (false/throw) a
     * principal that is no longer current. Run at upgrade (after `auth`;
     * refusal = 401), before every `authorize` and recipient filter of the
     * local router (and again after the host's decision with
     * `recheckAfterIo`, the default), and before/after the `calls()` and
     * `notifications()` hooks. With a custom `router`, wrap its hooks with
     * `withPrincipalRevalidation` yourself; upgrade and feature gating still
     * apply.
     */
    principal?: PrincipalRevalidation;
    /**
     * 0.119 (lane R6), opt-in: one host call per channel fan-out for every
     * recipient's subscribe check (see `ChannelAuthorizeBatch`). Without it
     * the local router asks `authorize` per recipient. Composed under the
     * principal revalidation and the verdict cache like `authorize`. Ignored
     * with a custom `router` (pass it to that router).
     */
    authorizeBatch?: ChannelAuthorizeBatch;
    /**
     * 0.119 (lane R6), opt-in: cache POSITIVE `authorize` verdicts per
     * (connection, channel, directory epoch) — contract V1–V7 in
     * `authority/verdictCache.ts`. `epoch(ctx)` must return the principal's
     * CURRENT directory epoch; any change misses and drops that connection's
     * verdicts, and so does a principal revalidation failure. Feed
     * membership events to `handle.authorityCache.invalidateChannel`.
     * Refusals are never cached. Ignored with a custom `router` (wrap its
     * hooks with `withAuthorityCache` yourself).
     */
    authorityCache?: AuthorityCacheOptions;
    /**
     * 0.146.0: the most channels one socket may hold on the local router; a
     * subscribe past it is refused with `CHANNEL_LIMIT`. Default
     * `DEFAULT_MAX_CHANNELS_PER_SOCKET` (256). Ignored with a custom `router`.
     */
    maxChannelsPerSocket?: number;
}
/**
 * 0.119: the services the built-in features register, typed by name. Present
 * only when the matching feature is attached (`chat()`, `notifications()`,
 * `calls()`); any other name stays a `WsService`.
 */
export interface KnownRealtimeServices {
    chat?: ChatService;
    notification?: NotificationService;
    call?: CallService;
    /** 0.143.0: the `pipeline()` feature's router — `emitEvent`, `publishRunEvent`, `getStats`. */
    pipeline?: PipelineWsRouter;
}
export type RealtimeServices = KnownRealtimeServices & Record<string, WsService>;
/**
 * One reading of the gateway process. 0.119 (lane R4); 0.120 (lane R6) adds
 * the handler's queue depth, inbound budget counters and event-loop
 * percentiles (`WsHandlerStats`), the verdict cache and the router's queues.
 */
export interface RealtimeStats extends WsHandlerStats {
    /** Connected sockets on this process. */
    sockets: number;
    /** Calls this process holds (0 without `calls()`). */
    activeCalls: number;
    /** Event-loop delay p99 / max in ms since the last `onStats` tick (or process start). */
    eventLoopDelayP99Ms: number;
    eventLoopDelayMaxMs: number;
    rssMb: number;
    ts: string;
    /** 0.120 (lane R6): verdict cache counters, when `authorityCache` is on. */
    authorityCache?: AuthorityCacheStats;
    /** 0.120 (lane R6): the router's own queues, when it reports them (`RedisRealtimeRouter.stats()`). */
    router?: Record<string, number>;
}
export interface RealtimeHandle extends WsHandlerHandle {
    router: RealtimeRouter;
    services: RealtimeServices;
    manifests: FeatureManifest[];
    /**
     * A snapshot of this process: sockets, calls, event-loop delay, RSS
     * (0.119); queue depth, inbound budget, verdict cache and router queues
     * (0.120, lane R6). `reset` restarts the peak queue depth and the
     * event-loop histograms after reading.
     */
    stats(opts?: {
        reset?: boolean;
    }): RealtimeStats;
    /**
     * Call `listener` with `stats()` every `intervalMs` (default 60 000) and
     * reset the event-loop histogram each tick. Returns the unsubscribe;
     * `dispose()` stops every subscription. The timer is unref'd.
     */
    onStats(listener: (stats: RealtimeStats) => void, opts?: {
        intervalMs?: number;
    }): () => void;
    /** 0.120 (lane R6): the verdict cache, when `authorityCache` is set — invalidate on membership events. */
    authorityCache?: AuthorityVerdictCache;
    /**
     * 0.143.0: emit a `pipeline:event` frame on `pipeline:run:<runId>`, and on
     * `pipeline:all` when the `pipeline()` feature enables that firehose.
     * Rejects when no `pipeline()` feature is attached. With a `channelFor`
     * mapping, emit to the mapped router channel through
     * `services.pipeline.emitEvent` instead.
     */
    publishPipelineEvent(runId: string, eventType: string, payload: unknown, envelope?: PipelineBusEnvelope): Promise<void>;
}
/**
 * Attach realtime features to an EXISTING http(s).Server.
 *
 * Zero-interference by design: the only mutation of your server is the
 * WS upgrade listener `createWsHandler` installs (and removes on dispose).
 * All HTTP routes, middleware and listeners you already have are untouched.
 */
export declare function attachRealtime(server: WsHandlerOptions['server'], opts: AttachRealtimeOptions): RealtimeHandle;
//# sourceMappingURL=attach.d.ts.map