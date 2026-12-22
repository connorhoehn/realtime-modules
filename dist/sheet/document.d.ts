import * as Y from 'yjs';
import type { SheetApplyResult, SheetChange, SheetOp, SheetSnapshot } from './types';
/** What a sheet with nothing in it reads as, and what a host shows before the document has arrived. */
export declare const EMPTY_SNAPSHOT: SheetSnapshot;
export interface Sheet {
    /** The sheet now. The same object until something changes. */
    snapshot(): SheetSnapshot;
    /**
     * Applies the ops in order, as one change and one undo step. What cannot
     * be done (a read-only column, a row somebody has deleted) is refused with
     * a reason, and the rest still happens.
     */
    apply(ops: SheetOp[], actor: string): SheetApplyResult;
    /** Called once per change, whoever made it. Returns the way to stop. */
    observe(callback: (change: SheetChange) => void): () => void;
    /** Undoes what was applied through this handle and nothing else, so each person needs a handle of their own. */
    undoManager: Y.UndoManager;
    destroy(): void;
}
/**
 * Opens the sheet called `name` in a document. Two sheets in one document need
 * two names. Opening writes nothing, so it is safe before the document has
 * arrived from the server.
 */
export declare function openSheet(ydoc: Y.Doc, name?: string): Sheet;
//# sourceMappingURL=document.d.ts.map