"use strict";
// realtime-modules/src/sheet/useSharedSheet.ts
//
// One person at a shared sheet: the snapshot to draw, the ops to change it,
// their own undo and their own view, and who else is on which cell.
//
// It creates no document, provider or socket. Those come from `useYjsDoc`, and
// the sheet inherits transport, snapshots and access checks from it, as the
// diagram canvas does.
Object.defineProperty(exports, "__esModule", { value: true });
exports.useSharedSheet = useSharedSheet;
const react_1 = require("react");
const useAwarenessRecord_1 = require("../client/useAwarenessRecord");
const document_1 = require("./document");
const stored_1 = require("./stored");
const view_1 = require("./view");
/** Awareness top-level key. Sibling of `user` / `cursor` / `diagram`. */
const SHEET_AWARENESS_KEY = 'sheet';
const NO_CELLS = [];
const neverChanges = () => () => { };
const emptySnapshot = () => document_1.EMPTY_SNAPSHOT;
const scopeOf = (record) => record.sheet;
const toPeer = (_clientId, { user, rowId, colId, editing }) => ({ ...user, rowId, colId, editing });
const samePeer = (a, b) => a.id === b.id && a.name === b.name && a.color === b.color && a.rowId === b.rowId && a.colId === b.colId && a.editing === b.editing;
function useSharedSheet(options) {
    const { ydoc, awareness, name = stored_1.DEFAULT_SHEET_NAME, actor } = options;
    const [sheet, setSheet] = (0, react_1.useState)(null);
    const [view, setView] = (0, react_1.useState)(view_1.EMPTY_VIEW);
    const [changedCells, setChangedCells] = (0, react_1.useState)(NO_CELLS);
    (0, react_1.useEffect)(() => {
        if (!ydoc)
            return;
        const opened = (0, document_1.openSheet)(ydoc, name);
        let hadContent = opened.snapshot().columns.length > 0;
        opened.observe(({ snapshot, cells, local }) => {
            // The sheet arriving is not a change to highlight.
            if (hadContent && !local)
                setChangedCells(cells);
            hadContent = snapshot.columns.length > 0;
        });
        setSheet(opened);
        return () => {
            opened.destroy();
            setSheet(null);
            // A view names columns by id, and the next sheet has others.
            setView(view_1.EMPTY_VIEW);
            setChangedCells(NO_CELLS);
        };
    }, [ydoc, name]);
    const snapshot = (0, react_1.useSyncExternalStore)(sheet?.observe ?? neverChanges, sheet?.snapshot ?? emptySnapshot, emptySnapshot);
    const { id, name: personName, color } = actor;
    const apply = (0, react_1.useCallback)((ops) => sheet?.apply(ops, id) ?? { inserted: [], refused: ops.map((_, op) => ({ op, message: 'The sheet is still opening.' })) }, [sheet, id]);
    const undo = (0, react_1.useCallback)(() => void sheet?.undoManager.undo(), [sheet]);
    const redo = (0, react_1.useCallback)(() => void sheet?.undoManager.redo(), [sheet]);
    const applyViewForEveryone = (0, react_1.useCallback)(() => {
        if (view.sort.length === 0)
            return;
        apply([{ op: 'apply-order', rowIds: (0, view_1.viewRows)(snapshot, { ...view_1.EMPTY_VIEW, sort: view.sort }) }]);
        // The shared order is this order now. Keeping the sort would go on
        // moving rows under this person as the others type.
        setView({ ...view, sort: [] });
    }, [apply, snapshot, view]);
    const base = (0, react_1.useMemo)(() => ({ sheet: name, user: { id, name: personName, color } }), [name, id, personName, color]);
    const { publish, peers: windows } = (0, useAwarenessRecord_1.useAwarenessRecord)({
        awareness, key: SHEET_AWARENESS_KEY, scope: name, scopeOf, base, toPeer, samePeer,
    });
    const setActiveCell = (0, react_1.useCallback)((cell) => publish({ rowId: cell?.rowId, colId: cell?.colId, editing: cell?.editing }), [publish]);
    const peers = (0, react_1.useMemo)(() => {
        const people = new Map();
        for (const peer of windows) {
            // Of two windows, the one that is on a cell says more.
            if (people.get(peer.id)?.rowId === undefined)
                people.set(peer.id, peer);
        }
        return [...people.values()];
    }, [windows]);
    return { snapshot, apply, undo, redo, view, setView, applyViewForEveryone, peers, setActiveCell, changedCells };
}
//# sourceMappingURL=useSharedSheet.js.map