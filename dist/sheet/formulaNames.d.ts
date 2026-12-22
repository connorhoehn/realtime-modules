import type { SheetColumn, SheetError, SheetErrorCode } from './types';
import type { Comparison } from './values';
/** Raised while reading a formula and turned into a `SheetError` by `compileFormula`; it never leaves this folder. */
export declare class FormulaProblem extends Error {
    readonly problem: SheetError;
    constructor(error: SheetErrorCode, message: string);
}
export type FormulaSymbol = '+' | '-' | '*' | '/' | '(' | ')' | ',' | Comparison;
/** No `colId`: there is no such column. */
interface NamedColumn {
    colId?: string;
    name: string;
}
export type FormulaToken = {
    start: number;
    end: number;
} & ({
    kind: 'number';
    value: number;
} | {
    kind: 'text';
    value: string;
} | {
    kind: 'check';
    value: boolean;
} | {
    kind: 'symbol';
    symbol: FormulaSymbol;
} | {
    kind: 'function';
    name: string;
}
/** Every entry of a column: Headcount, as in SUM(Headcount). */
 | ({
    kind: 'column';
} & NamedColumn)
/** This row's cell: [Headcount]. */
 | ({
    kind: 'cell';
} & NamedColumn));
/** The columns a formula can name, looked up by title and by id. */
export declare class ColumnNames {
    private readonly byTitle;
    private readonly titles;
    /** Longest first, so "Team size" is not read as "Team". */
    private readonly longestFirst;
    /** `retired`: deleted columns, which a formula still shows by title but no longer finds. */
    constructor(columns: readonly Pick<SheetColumn, 'id' | 'title'>[], retired?: readonly Pick<SheetColumn, 'id' | 'title'>[]);
    find(title: string): string | undefined;
    title(colId: string): string | undefined;
    /** The longest title written out at this place, the way somebody types SUM(Cost (USD)). */
    titleAt(source: string, at: number): string | undefined;
    /** The title as a formula names a whole column: in quotes when it could be read as something else. */
    written(title: string): string;
}
export declare function readTokens(source: string, names: ColumnNames): FormulaToken[];
/** As typed, to as kept: titles become ids. A name no column has stays a name. */
export declare const storeFormula: (source: string, names: ColumnNames) => string;
/** As kept, to as shown. */
export declare const showFormula: (stored: string, names: ColumnNames) => string;
export {};
//# sourceMappingURL=formulaNames.d.ts.map