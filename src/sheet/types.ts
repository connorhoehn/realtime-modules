// realtime-modules/src/sheet/types.ts
//
// The shapes a shared sheet is made of. Rows and columns have stable ids and
// nothing addresses a cell by position, so sorting, inserting and two people
// editing never move a value under someone.

/** The most a sheet holds. An op that would pass a limit is refused, with a sentence saying so. */
export const MAX_SHEET_ROWS = 5_000;
export const MAX_SHEET_COLUMNS = 60;

export const SHEET_COLUMN_TYPES = ['text', 'number', 'date', 'choice', 'check'] as const;
export type SheetColumnType = (typeof SHEET_COLUMN_TYPES)[number];

export interface SheetColumn {
    id: string;
    /** Unique in a snapshot: a second "Cost" reads as "Cost 2". */
    title: string;
    /** How the column's cells are read. Changing it never rewrites a cell. */
    type: SheetColumnType;
    /** Pixels. */
    width?: number;
    /** The values a `choice` column offers. */
    choices?: string[];
    /** `set` on this column is refused. */
    readOnly?: boolean;
}

/** What a cell can hold. A date is the text `YYYY-MM-DD`; `null` is an empty cell. */
export type SheetValue = string | number | boolean | null;

export interface SheetCell {
    /** The value, read through the column's type. `null` when `f` is set: ask `evaluate`. */
    v: SheetValue;
    /** The formula as typed, "=SUM(Headcount)", with every column under its current title. */
    f?: string;
    /** Who wrote it, as passed to `apply`. Absent on a cell that came with a seed. */
    by?: string;
    /** When, epoch ms on the writer's clock. */
    at?: number;
}

/** Why a formula has no value: `syntax` it cannot be read, `name` a column is missing, `value` the wrong kind of value, `divide` by zero, `cycle` it depends on itself. */
export type SheetErrorCode = 'syntax' | 'name' | 'value' | 'divide' | 'cycle';

export interface SheetError {
    error: SheetErrorCode;
    /** One plain sentence for the person looking at the cell. */
    message: string;
}

export interface SheetCellRef {
    rowId: string;
    colId: string;
}

/** One reading of a sheet. Never changes; a change makes a new one, and unchanged cells keep their identity. */
export interface SheetSnapshot {
    columns: SheetColumn[];
    /** Every row in the shared order. A person's own sort and filter are `viewRows`. */
    rowIds: string[];
    cell(rowId: string, colId: string): SheetCell | undefined;
}

export interface SheetSort {
    colId: string;
    dir: 'asc' | 'desc';
}

export type SheetFilterOp = 'is' | 'is-not' | 'contains' | 'gt' | 'lt' | 'empty' | 'not-empty' | 'one-of';

export interface SheetFilter {
    colId: string;
    op: SheetFilterOp;
    value?: string | number | string[];
}

/** One person's own way of looking at the sheet. Never written to the document. */
export interface SheetView {
    sort: SheetSort[];
    filters: SheetFilter[];
    /** Rows with this text in any cell. */
    query: string;
}

export type SheetOp =
    /**
     * A string starting "=" is a formula, `null` or "" empties the cell, and an
     * apostrophe before = + - or @ keeps the rest as text, as spreadsheets do.
     */
    | { op: 'set'; cells: { rowId: string; colId: string; value: SheetValue }[] }
    /** Without `before`, at the end. */
    | { op: 'insert-rows'; before?: string; count: number }
    | { op: 'delete-rows'; rowIds: string[] }
    | { op: 'insert-column'; before?: string; column: Omit<SheetColumn, 'id'> }
    /** A property set to `undefined` is cleared. `id` is ignored. */
    | { op: 'update-column'; colId: string; patch: Partial<SheetColumn> }
    | { op: 'delete-column'; colId: string }
    /** Rows that are not listed keep the place they have. */
    | { op: 'apply-order'; rowIds: string[] };

export interface SheetApplyResult {
    /** Ids of the rows and columns the ops made, in order. */
    inserted: string[];
    /** What was not done, and why. Everything else was. */
    refused: { op: number; message: string }[];
}

export interface SheetChange {
    snapshot: SheetSnapshot;
    /** Cells that read differently now, those of removed rows included. */
    cells: SheetCellRef[];
    /** Made through this handle (an undo included), as opposed to arriving from someone else. */
    local: boolean;
}

/** A sheet's first content, before rows and columns have ids: the rows are positional, one value per column. */
export interface SheetSeed {
    columns: Omit<SheetColumn, 'id'>[];
    /** Values as `set` takes them. */
    rows: SheetValue[][];
    /** What `sheetFromCsv` left out because a file was over the limits. */
    dropped?: { rows: number; columns: number };
}
