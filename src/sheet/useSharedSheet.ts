// realtime-modules/src/sheet/useSharedSheet.ts
//
// One person at a shared sheet: the snapshot to draw, the ops to change it,
// their own undo and their own view, and who else is on which cell.
//
// It creates no document, provider or socket. Those come from `useYjsDoc`, and
// the sheet inherits transport, snapshots and access checks from it, as the
// diagram canvas does.

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type * as Y from 'yjs';
import { useAwarenessRecord, type AwarenessLike } from '../client/useAwarenessRecord';
import { EMPTY_SNAPSHOT, openSheet, type Sheet } from './document';
import { DEFAULT_SHEET_NAME } from './stored';
import type { SheetApplyResult, SheetCellRef, SheetOp, SheetSnapshot, SheetView } from './types';
import { EMPTY_VIEW, viewRows } from './view';

/** Awareness top-level key. Sibling of `user` / `cursor` / `diagram`. */
const SHEET_AWARENESS_KEY = 'sheet';

export interface SheetActor {
    id: string;
    name: string;
    color: string;
}

/** Somebody else with the sheet open. */
export interface SheetPeer extends SheetActor {
    /** The cell they are on, if any. */
    rowId?: string;
    colId?: string;
    /** They are typing in it. */
    editing?: boolean;
}

/** What each person publishes. A page can hold several sheets, so it says which one. */
interface SheetPresence {
    sheet: string;
    user: SheetActor;
    rowId?: string;
    colId?: string;
    editing?: boolean;
    t?: number;
}

export interface UseSharedSheetOptions {
    /** The shared document. `null` until the provider has one; the sheet is then empty. */
    ydoc: Y.Doc | null;
    /** Awareness from the same provider. Without it there are no peers. */
    awareness?: AwarenessLike | null;
    /** Which sheet in the document. Two sheets in one document need two names. */
    name?: string;
    /** The person at this screen. The id is written on every cell they change. */
    actor: SheetActor;
}

export interface UseSharedSheetReturn {
    snapshot: SheetSnapshot;
    /** Changes the sheet as `actor`. Says what was added and what was refused. */
    apply: (ops: SheetOp[]) => SheetApplyResult;
    /** Takes back this person's last change, never somebody else's. */
    undo: () => void;
    redo: () => void;
    /** This person's own sort, filters and search. Nobody else sees it. */
    view: SheetView;
    setView: (view: SheetView) => void;
    /** Makes this person's sort the order of the rows for everybody. The filters stay their own. */
    applyViewForEveryone: () => void;
    /** Everyone else here, once each however many windows they have open. */
    peers: SheetPeer[];
    /** Tells the others which cell this person is on, or that they are on none. */
    setActiveCell: (cell: (SheetCellRef & { editing?: boolean }) | null) => void;
    /** The cells somebody else changed last: a new list per change, to highlight for a moment. */
    changedCells: readonly SheetCellRef[];
}

const NO_CELLS: readonly SheetCellRef[] = [];
const neverChanges = () => () => {};
const emptySnapshot = () => EMPTY_SNAPSHOT;

const scopeOf = (record: SheetPresence): string => record.sheet;
const toPeer = (_clientId: number, { user, rowId, colId, editing }: SheetPresence): SheetPeer => ({ ...user, rowId, colId, editing });
const samePeer = (a: SheetPeer, b: SheetPeer): boolean =>
    a.id === b.id && a.name === b.name && a.color === b.color && a.rowId === b.rowId && a.colId === b.colId && a.editing === b.editing;

export function useSharedSheet(options: UseSharedSheetOptions): UseSharedSheetReturn {
    const { ydoc, awareness, name = DEFAULT_SHEET_NAME, actor } = options;
    const [sheet, setSheet] = useState<Sheet | null>(null);
    const [view, setView] = useState<SheetView>(EMPTY_VIEW);
    const [changedCells, setChangedCells] = useState(NO_CELLS);

    useEffect(() => {
        if (!ydoc) return;
        const opened = openSheet(ydoc, name);
        let hadContent = opened.snapshot().columns.length > 0;
        opened.observe(({ snapshot, cells, local }) => {
            // The sheet arriving is not a change to highlight.
            if (hadContent && !local) setChangedCells(cells);
            hadContent = snapshot.columns.length > 0;
        });
        setSheet(opened);
        return () => {
            opened.destroy();
            setSheet(null);
            // A view names columns by id, and the next sheet has others.
            setView(EMPTY_VIEW);
            setChangedCells(NO_CELLS);
        };
    }, [ydoc, name]);

    const snapshot = useSyncExternalStore(sheet?.observe ?? neverChanges, sheet?.snapshot ?? emptySnapshot, emptySnapshot);

    const { id, name: personName, color } = actor;
    const apply = useCallback(
        (ops: SheetOp[]): SheetApplyResult =>
            sheet?.apply(ops, id) ?? { inserted: [], refused: ops.map((_, op) => ({ op, message: 'The sheet is still opening.' })) },
        [sheet, id],
    );
    const undo = useCallback(() => void sheet?.undoManager.undo(), [sheet]);
    const redo = useCallback(() => void sheet?.undoManager.redo(), [sheet]);

    const applyViewForEveryone = useCallback(() => {
        if (view.sort.length === 0) return;
        apply([{ op: 'apply-order', rowIds: viewRows(snapshot, { ...EMPTY_VIEW, sort: view.sort }) }]);
        // The shared order is this order now. Keeping the sort would go on
        // moving rows under this person as the others type.
        setView({ ...view, sort: [] });
    }, [apply, snapshot, view]);

    const base = useMemo<SheetPresence>(() => ({ sheet: name, user: { id, name: personName, color } }), [name, id, personName, color]);
    const { publish, peers: windows } = useAwarenessRecord<SheetPresence, SheetPeer>({
        awareness, key: SHEET_AWARENESS_KEY, scope: name, scopeOf, base, toPeer, samePeer,
    });
    const setActiveCell = useCallback<UseSharedSheetReturn['setActiveCell']>(
        (cell) => publish({ rowId: cell?.rowId, colId: cell?.colId, editing: cell?.editing }),
        [publish],
    );
    const peers = useMemo(() => {
        const people = new Map<string, SheetPeer>();
        for (const peer of windows) {
            // Of two windows, the one that is on a cell says more.
            if (people.get(peer.id)?.rowId === undefined) people.set(peer.id, peer);
        }
        return [...people.values()];
    }, [windows]);

    return { snapshot, apply, undo, redo, view, setView, applyViewForEveryone, peers, setActiveCell, changedCells };
}
