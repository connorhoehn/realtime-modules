// realtime-modules/src/adapters/excalidraw/useCollaborativeDiagram.ts
//
// The hook a host app (or a ui-components composite) consumes to make an
// Excalidraw canvas collaborative. It owns the binding lifecycle and the
// awareness read/write for presence — and nothing else.
//
// ---------------------------------------------------------------------------
// It does not create a Y.Doc, a provider, or a socket
// ---------------------------------------------------------------------------
// Those already exist and are already generic: `useYjsDoc` + `GatewayProvider`
// in `./client`, `CRDTService` + `SnapshotManager` in `./server`. That stack is
// schema-agnostic — it applies opaque Yjs updates and snapshots opaque Yjs
// state — so a diagram inherits transport, snapshots, hot cache, idle
// eviction, cross-node fan-out and authz without one line of new sync code.
// Nothing here is diagram-specific except the shape of the data.
//
// Presence over the board (the sibling `diagram` awareness key, the throttle,
// the heartbeat, dropping a peer whose tab closed) is `useAwarenessRecord` in
// `./client`; this file only says what a diagram's record holds.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { useAwarenessRecord, type AwarenessLike } from '../../client/useAwarenessRecord';
import {
    ExcalidrawYjsBinding,
    DEFAULT_DIAGRAM_ROOT,
    diagramRootName,
} from './ExcalidrawYjsBinding';
import type {
    DiagramCollaborator,
    DiagramElement,
    DiagramIdentity,
    DiagramPresence,
} from './types';

export type { AwarenessLike };

/** Awareness top-level key. Sibling of `user` / `cursor` / `call`. */
export const DIAGRAM_AWARENESS_KEY = 'diagram';

const DEFAULT_COLOR = '#3b82f6';

export interface UseCollaborativeDiagramOptions {
    /** Shared document. `null` while the provider is still bootstrapping. */
    ydoc: Y.Doc | null;
    /** Awareness from the same provider. Omit to run without live pointers. */
    awareness?: AwarenessLike | null;
    /**
     * Which diagram on the page this is.
     *
     * Omit for a standalone diagram that owns its whole Y.Doc. Pass a block id
     * when the diagram is one macro among many on a page — it namespaces both
     * the Y.Doc root type and the awareness pointers.
     */
    blockId?: string;
    /** Local identity, echoed to peers so they can label your cursor. */
    user?: DiagramIdentity;
    /**
     * Fires when REMOTE changes land. Never fires for this client's own
     * `commitLocal` writes, so there is no echo to guard against.
     */
    onRemoteElements?: (elements: DiagramElement[]) => void;
}

export interface UseCollaborativeDiagramReturn {
    binding: ExcalidrawYjsBinding | null;
    /** True once the binding exists and the scene can be read/written. */
    ready: boolean;
    /** Remote participants over THIS diagram, self excluded. */
    collaborators: DiagramCollaborator[];
    /**
     * Everyone on this board INCLUDING the local user, self first.
     *
     * This is what a "who is here" list wants. `collaborators` is what
     * Excalidraw's collaborator map wants — it draws your own cursor from your
     * own pointer and would render a duplicate if you were in it.
     */
    participants: DiagramCollaborator[];
    /** Push the local scene into the shared doc. Safe to call every onChange. */
    commitLocal: (elements: readonly DiagramElement[]) => void;
    /**
     * Publish local presence. Fields are MERGED over the last published record,
     * so a pointer update does not erase the selection and vice versa.
     * Throttled internally.
     */
    publishPresence: (patch: DiagramPresencePatch) => void;
    /** Current shared scene, in z-order. */
    readAll: () => DiagramElement[];
}

/** The fields a caller may update. `blockId`, `user` and `t` are the hook's. */
export type DiagramPresencePatch = Partial<
    Pick<DiagramPresence, 'pointer' | 'button' | 'selectedElementIds' | 'viewport'>
>;

const scopeOf = (record: DiagramPresence): string => record.blockId;

/**
 * Identity: the page's `user` first. In a DOCUMENT `useAwarenessState` owns
 * that field and fills it from the app's real identity, so it is the better
 * answer. On the STANDALONE board there is no useAwarenessState at all and the
 * field does not exist, which is why the diagram record carries its own copy to
 * fall back to — without it every peer on a board renders "Anonymous" in the
 * same default blue.
 */
function toCollaborator(clientId: number, diagram: DiagramPresence, state: Record<string, unknown>): DiagramCollaborator {
    const peer = (state?.user ?? {}) as Record<string, unknown>;
    const self = diagram.user;
    return {
        clientId: String(clientId),
        userId: (typeof peer.userId === 'string' && peer.userId) || self?.userId || undefined,
        displayName:
            (typeof peer.displayName === 'string' && peer.displayName) ||
            (typeof peer.name === 'string' && peer.name) ||
            self?.displayName ||
            'Anonymous',
        color: (typeof peer.color === 'string' && peer.color) || self?.color || DEFAULT_COLOR,
        pointer: diagram.pointer,
        button: diagram.button,
        selectedElementIds: diagram.selectedElementIds,
        viewport: diagram.viewport,
    };
}

export function useCollaborativeDiagram(
    options: UseCollaborativeDiagramOptions,
): UseCollaborativeDiagramReturn {
    const { ydoc, awareness, blockId, user, onRemoteElements } = options;

    const rootName = blockId ? diagramRootName(blockId) : DEFAULT_DIAGRAM_ROOT;
    const scopeId = blockId ?? DEFAULT_DIAGRAM_ROOT;

    const [binding, setBinding] = useState<ExcalidrawYjsBinding | null>(null);

    const onRemoteRef = useRef(onRemoteElements);
    onRemoteRef.current = onRemoteElements;

    // ---- Binding lifecycle -------------------------------------------------
    useEffect(() => {
        if (!ydoc) {
            setBinding(null);
            return;
        }
        const b = new ExcalidrawYjsBinding({ ydoc, rootName });
        setBinding(b);

        const unobserve = b.observe((elements) => {
            onRemoteRef.current?.(elements);
        });

        return () => {
            unobserve();
            b.destroy();
            setBinding(null);
        };
    }, [ydoc, rootName]);

    // ---- Local identity ----------------------------------------------------
    // Held as a stable primitive triple so presence is not republished on
    // every render just because the caller built a fresh object.
    const userId = user?.userId;
    const displayName = user?.displayName ?? 'Anonymous';
    const color = user?.color || DEFAULT_COLOR;

    const identity = useMemo<DiagramIdentity>(
        () => ({ displayName, color, ...(userId ? { userId } : {}) }),
        [displayName, color, userId],
    );

    const base = useMemo<DiagramPresence>(() => ({ blockId: scopeId, user: identity }), [scopeId, identity]);
    const { publish: publishPresence, peers: collaborators } = useAwarenessRecord<DiagramPresence, DiagramCollaborator>({
        awareness,
        key: DIAGRAM_AWARENESS_KEY,
        scope: scopeId,
        scopeOf,
        base,
        toPeer: toCollaborator,
        samePeer: sameCollaborator,
    });

    const participants = useMemo<DiagramCollaborator[]>(
        () => [
            {
                clientId: awareness ? String(awareness.clientID) : 'local',
                displayName,
                color,
                isSelf: true,
                ...(userId ? { userId } : {}),
            },
            ...collaborators,
        ],
        [awareness, collaborators, displayName, color, userId],
    );

    const commitLocal = useCallback(
        (elements: readonly DiagramElement[]) => {
            binding?.commitLocal(elements);
        },
        [binding],
    );

    const readAll = useCallback((): DiagramElement[] => binding?.readAll() ?? [], [binding]);

    return useMemo(
        () => ({
            binding,
            ready: binding !== null,
            collaborators,
            participants,
            commitLocal,
            publishPresence,
            readAll,
        }),
        [binding, collaborators, participants, commitLocal, publishPresence, readAll],
    );
}

/** Whether a collaborator would be drawn the same, field by field. */
function sameCollaborator(x: DiagramCollaborator, y: DiagramCollaborator): boolean {
    if (
        x.clientId !== y.clientId ||
        x.displayName !== y.displayName ||
        x.color !== y.color ||
        x.button !== y.button ||
        x.pointer?.x !== y.pointer?.x ||
        x.pointer?.y !== y.pointer?.y ||
        x.pointer?.tool !== y.pointer?.tool ||
        // Without this a pure scroll or zoom — no pointer movement — is
        // judged "no change" and never reaches a follower, which is the
        // exact case follow mode exists to cover.
        x.viewport?.scrollX !== y.viewport?.scrollX ||
        x.viewport?.scrollY !== y.viewport?.scrollY ||
        x.viewport?.zoom !== y.viewport?.zoom
    ) {
        return false;
    }
    const xs = x.selectedElementIds;
    const ys = y.selectedElementIds;
    if (xs !== ys) {
        const xk = xs ? Object.keys(xs) : [];
        const yk = ys ? Object.keys(ys) : [];
        if (xk.length !== yk.length) return false;
        for (const k of xk) if (!ys || !ys[k]) return false;
    }
    return true;
}
