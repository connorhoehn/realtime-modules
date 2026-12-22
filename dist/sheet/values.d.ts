import type { SheetColumnType, SheetError, SheetValue } from './types';
export declare function isSheetError(value: SheetValue | SheetError): value is SheetError;
/** "1,200", "-3.5", "2e6": the whole text is a number, or it is not one. */
export declare function parseNumber(text: string): number | undefined;
/** `YYYY-MM-DD` for a day that exists. */
export declare function isoDate(year: number, month: number, day: number): string | undefined;
/** Reads `2026-3-4` as `2026-03-04`. "3/4/2026" is not read: it is two different days in two countries. */
export declare function parseDate(text: string): string | undefined;
export declare const parseCheck: (text: string) => boolean | undefined;
/** A value as plain text: what a search looks through and a CSV holds. */
export declare function valueText(value: SheetValue): string;
/** What a cell reads as in a column of each type. Text a type cannot read stays as it was typed. */
export declare const READ_AS: Record<SheetColumnType, (value: SheetValue) => SheetValue>;
/** What somebody typed, sorted into a formula or a value. `undefined` empties the cell. */
export declare function readInput(value: SheetValue): {
    f: string;
} | {
    v: string | number | boolean;
} | undefined;
/** Text made safe to open in a spreadsheet program, with an apostrophe in front. A number, "-5" included, needs none. */
export declare const escapeFormulaText: (text: string) => string;
export declare const unescapeFormulaText: (text: string) => string;
export type Comparison = '=' | '<>' | '<' | '<=' | '>' | '>=';
/** `undefined` when the two cannot be put in an order ("Ana" < 5). They can always be told apart. */
export declare function compareValues(op: Comparison, a: SheetValue, b: SheetValue): boolean | undefined;
/** Sort order for one column. Empty cells and errors stay last in both directions. */
export declare function sortValues(a: SheetValue | SheetError, b: SheetValue | SheetError, dir: 'asc' | 'desc'): number;
//# sourceMappingURL=values.d.ts.map