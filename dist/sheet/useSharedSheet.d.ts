import type * as Y from 'yjs';
import { type AwarenessLike } from '../client/useAwarenessRecord';
import type { SheetApplyResult, SheetCellRef, SheetOp, SheetSnapshot, SheetView } from './types';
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
    setActiveCell: (cell: (SheetCellRef & {
        editing?: boolean;
    }) | null) => void;
    /** The cells somebody else changed last: a new list per change, to highlight for a moment. */
    changedCells: readonly SheetCellRef[];
}
export declare function useSharedSheet(options: UseSharedSheetOptions): UseSharedSheetReturn;
//# sourceMappingURL=useSharedSheet.d.ts.map