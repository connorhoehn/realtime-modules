import { type SheetSeed, type SheetSnapshot, type SheetView } from './types';
/**
 * Reads a CSV file. The first record is the column titles; the types are
 * guessed. A cell starting "=" is a formula of ours, and an apostrophe in
 * front of = + - or @ comes off again, so a file from `sheetToCsv` comes back
 * as it was.
 */
export declare function sheetFromCsv(text: string): SheetSeed;
/**
 * The sheet as CSV: formulas as their results, a view's own rows and order
 * when one is given. Text that a spreadsheet program would run as a formula
 * gets an apostrophe in front. The byte order mark is what makes Excel read
 * accents properly.
 */
export declare function sheetToCsv(snapshot: SheetSnapshot, view?: SheetView): string;
//# sourceMappingURL=csv.d.ts.map