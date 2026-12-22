// realtime-modules/src/sheet/stored.ts
//
// How a sheet is kept in a Y.Doc: one root `Y.Map` per sheet, flat, five kinds
// of key.
//
//   row:<id>          the row's place in the shared order (see rowOrder.ts)
//   col:<id>          the column as it was made: title, type, place
//   col:<id>:<prop>   a property changed since; `null` is "cleared"
//   gone:<id>         the row or column was deleted
//   cell:<row>:<col>  { v } or { f }, with who wrote it and when
//
// ## Why it is flat
//
// A map inside a map has to be created by somebody, and two people creating it
// at once keep one and lose everything written into the other (it cost a whole
// diagram; see ExcalidrawYjsBinding). Here every fact has its own key, so
// concurrent edits meet only when two people change the same fact, and then
// everybody ends on the same one.
//
// ## Why a delete is a mark
//
// Sorting for everyone writes the place of every row. If deleting a row took
// its key away, a sort at the same moment would bring it back. The mark wins
// over any order, and an undo takes it off again. The row's cells are really
// deleted, so a long-lived sheet does not carry the text of every row it ever
// had; an edit somebody made to one of them at that moment is kept, and shows
// if the delete is undone.

import { storeFormula, type ColumnNames } from './formulaNames';
import type { SheetColumn, SheetValue } from './types';
import { readInput } from './values';

export const DEFAULT_SHEET_NAME = 'sheet';

/** A column as it is kept: `SheetColumn` without its id, plus its place in the order. */
export type StoredColumn = Omit<SheetColumn, 'id'> & { place: string };

/** A cell as it is kept. `f` names columns by id. */
export type StoredCell = ({ v: Exclude<SheetValue, null> } | { f: string }) & { by?: string; at?: number };

export const COLUMN_PROPERTIES = ['title', 'type', 'width', 'choices', 'readOnly'] as const satisfies readonly Exclude<keyof SheetColumn, 'id'>[];

/** Ids hold no colon, so a key splits back into its parts. */
export const rowKey = (id: string) => `row:${id}`;
export const columnKey = (id: string) => `col:${id}`;
export const propertyKey = (id: string, property: (typeof COLUMN_PROPERTIES)[number]) => `col:${id}:${property}`;
export const goneKey = (id: string) => `gone:${id}`;
export const cellKey = (rowId: string, colId: string) => `cell:${rowId}:${colId}`;

/** What somebody typed, as it is kept. `undefined` for an empty cell, which has no key. */
export function toStoredCell(value: SheetValue, names: () => ColumnNames): StoredCell | undefined {
    const input = readInput(value);
    return input && 'f' in input ? { f: storeFormula(input.f, names()) } : input;
}
