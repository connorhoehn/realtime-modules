"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.DIAGRAM_AWARENESS_KEY = void 0;
exports.useCollaborativeDiagram = useCollaborativeDiagram;
const react_1 = require("react");
const useAwarenessRecord_1 = require("../../client/useAwarenessRecord");
const ExcalidrawYjsBinding_1 = require("./ExcalidrawYjsBinding");
/** Awareness top-level key. Sibling of `user` / `cursor` / `call`. */
exports.DIAGRAM_AWARENESS_KEY = 'diagram';
const DEFAULT_COLOR = '#3b82f6';
const scopeOf = (record) => record.blockId;
/**
 * Identity: the page's `user` first. In a DOCUMENT `useAwarenessState` owns
 * that field and fills it from the app's real identity, so it is the better
 * answer. On the STANDALONE board there is no useAwarenessState at all and the
 * field does not exist, which is why the diagram record carries its own copy to
 * fall back to — without it every peer on a board renders "Anonymous" in the
 * same default blue.
 */
function toCollaborator(clientId, diagram, state) {
    const peer = (state?.user ?? {});
    const self = diagram.user;
    return {
        clientId: String(clientId),
        userId: (typeof peer.userId === 'string' && peer.userId) || self?.userId || undefined,
        displayName: (typeof peer.displayName === 'string' && peer.displayName) ||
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
function useCollaborativeDiagram(options) {
    const { ydoc, awareness, blockId, user, onRemoteElements } = options;
    const rootName = blockId ? (0, ExcalidrawYjsBinding_1.diagramRootName)(blockId) : ExcalidrawYjsBinding_1.DEFAULT_DIAGRAM_ROOT;
    const scopeId = blockId ?? ExcalidrawYjsBinding_1.DEFAULT_DIAGRAM_ROOT;
    const [binding, setBinding] = (0, react_1.useState)(null);
    const onRemoteRef = (0, react_1.useRef)(onRemoteElements);
    onRemoteRef.current = onRemoteElements;
    // ---- Binding lifecycle -------------------------------------------------
    (0, react_1.useEffect)(() => {
        if (!ydoc) {
            setBinding(null);
            return;
        }
        const b = new ExcalidrawYjsBinding_1.ExcalidrawYjsBinding({ ydoc, rootName });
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
    const identity = (0, react_1.useMemo)(() => ({ displayName, color, ...(userId ? { userId } : {}) }), [displayName, color, userId]);
    const base = (0, react_1.useMemo)(() => ({ blockId: scopeId, user: identity }), [scopeId, identity]);
    const { publish: publishPresence, peers: collaborators } = (0, useAwarenessRecord_1.useAwarenessRecord)({
        awareness,
        key: exports.DIAGRAM_AWARENESS_KEY,
        scope: scopeId,
        scopeOf,
        base,
        toPeer: toCollaborator,
        samePeer: sameCollaborator,
    });
    const participants = (0, react_1.useMemo)(() => [
        {
            clientId: awareness ? String(awareness.clientID) : 'local',
            displayName,
            color,
            isSelf: true,
            ...(userId ? { userId } : {}),
        },
        ...collaborators,
    ], [awareness, collaborators, displayName, color, userId]);
    const commitLocal = (0, react_1.useCallback)((elements) => {
        binding?.commitLocal(elements);
    }, [binding]);
    const readAll = (0, react_1.useCallback)(() => binding?.readAll() ?? [], [binding]);
    return (0, react_1.useMemo)(() => ({
        binding,
        ready: binding !== null,
        collaborators,
        participants,
        commitLocal,
        publishPresence,
        readAll,
    }), [binding, collaborators, participants, commitLocal, publishPresence, readAll]);
}
/** Whether a collaborator would be drawn the same, field by field. */
function sameCollaborator(x, y) {
    if (x.clientId !== y.clientId ||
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
        x.viewport?.zoom !== y.viewport?.zoom) {
        return false;
    }
    const xs = x.selectedElementIds;
    const ys = y.selectedElementIds;
    if (xs !== ys) {
        const xk = xs ? Object.keys(xs) : [];
        const yk = ys ? Object.keys(ys) : [];
        if (xk.length !== yk.length)
            return false;
        for (const k of xk)
            if (!ys || !ys[k])
                return false;
    }
    return true;
}
//# sourceMappingURL=useCollaborativeDiagram.js.map