import { type ColumnNames } from './formulaNames';
import { type SheetCellRef, type SheetColumn, type SheetOp } from './types';
export interface SheetWriter {
    /** Whether a row or column is there and not deleted. */
    has(kind: 'row' | 'col', id: string): boolean;
    /** Live rows or columns and their places in the order. */
    places(kind: 'row' | 'col'): Map<string, string>;
    /** Live columns, in order. */
    columns(): SheetColumn[];
    names(): ColumnNames;
    /** Every cell with a formula. */
    formulas(): Iterable<SheetCellRef>;
    get(key: string): unknown;
    put(key: string, value: unknown): void;
    remove(key: string): void;
    /** Who is writing and when, for a cell. */
    stamp: {
        by: string;
        at: number;
    };
    /** Reports the id of a new row or column. */
    inserted(id: string): void;
    /** Says once per op why something was not done. */
    refuse(message: string): void;
}
export declare const SHEET_OPS: {
    [K in SheetOp['op']]: (op: Extract<SheetOp, {
        op: K;
    }>, sheet: SheetWriter) => void;
};
//# sourceMappingURL=ops.d.ts.map