import { type ColumnEntries, type FormulaResult } from './functions';
import { type ColumnNames } from './formulaNames';
import type { SheetError } from './types';
/** Where a running formula gets its values: this row's cell, or everything in a column. */
export interface FormulaReads {
    cell(colId: string): FormulaResult;
    column(colId: string): ColumnEntries;
}
type Step = (reads: FormulaReads) => FormulaResult;
export interface Formula {
    run: Step;
    /** Columns read from the formula's own row. */
    cells: ReadonlySet<string>;
    /** Columns read whole. */
    columns: ReadonlySet<string>;
}
export declare const isReadable: (formula: Formula | SheetError) => formula is Formula;
export declare function compileFormula(source: string, names: ColumnNames): Formula | SheetError;
export {};
//# sourceMappingURL=formula.d.ts.map