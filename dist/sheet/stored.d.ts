import { type ColumnNames } from './formulaNames';
import type { SheetColumn, SheetValue } from './types';
export declare const DEFAULT_SHEET_NAME = "sheet";
/** A column as it is kept: `SheetColumn` without its id, plus its place in the order. */
export type StoredColumn = Omit<SheetColumn, 'id'> & {
    place: string;
};
/** A cell as it is kept. `f` names columns by id. */
export type StoredCell = ({
    v: Exclude<SheetValue, null>;
} | {
    f: string;
}) & {
    by?: string;
    at?: number;
};
export declare const COLUMN_PROPERTIES: readonly ["title", "type", "width", "choices", "readOnly"];
/** Ids hold no colon, so a key splits back into its parts. */
export declare const rowKey: (id: string) => string;
export declare const columnKey: (id: string) => string;
export declare const propertyKey: (id: string, property: (typeof COLUMN_PROPERTIES)[number]) => string;
export declare const goneKey: (id: string) => string;
export declare const cellKey: (rowId: string, colId: string) => string;
/** What somebody typed, as it is kept. `undefined` for an empty cell, which has no key. */
export declare function toStoredCell(value: SheetValue, names: () => ColumnNames): StoredCell | undefined;
//# sourceMappingURL=stored.d.ts.map