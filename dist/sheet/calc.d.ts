import { type FormulaResult } from './functions';
import type { SheetCellRef, SheetSnapshot } from './types';
export interface CalcChange {
    /** Cells written, emptied, or gone or back with their row. */
    cells: readonly SheetCellRef[];
    /** Rows were added or removed. */
    rows: boolean;
}
/** What a cell reads as: its value, or its formula worked out. A formula that cannot be is a `SheetError`; this never throws. */
export declare function evaluate(snapshot: SheetSnapshot, rowId: string, colId: string): FormulaResult;
/**
 * Hands the results of one snapshot to the next, less what changed. Whoever
 * still holds the old snapshot can go on asking it: it starts again from its
 * own cells.
 */
export declare function carryResults(from: SheetSnapshot, to: SheetSnapshot, change: CalcChange): void;
//# sourceMappingURL=calc.d.ts.map