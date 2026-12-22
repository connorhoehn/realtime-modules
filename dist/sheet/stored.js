"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.cellKey = exports.goneKey = exports.propertyKey = exports.columnKey = exports.rowKey = exports.COLUMN_PROPERTIES = exports.DEFAULT_SHEET_NAME = void 0;
exports.toStoredCell = toStoredCell;
const formulaNames_1 = require("./formulaNames");
const values_1 = require("./values");
exports.DEFAULT_SHEET_NAME = 'sheet';
exports.COLUMN_PROPERTIES = ['title', 'type', 'width', 'choices', 'readOnly'];
/** Ids hold no colon, so a key splits back into its parts. */
const rowKey = (id) => `row:${id}`;
exports.rowKey = rowKey;
const columnKey = (id) => `col:${id}`;
exports.columnKey = columnKey;
const propertyKey = (id, property) => `col:${id}:${property}`;
exports.propertyKey = propertyKey;
const goneKey = (id) => `gone:${id}`;
exports.goneKey = goneKey;
const cellKey = (rowId, colId) => `cell:${rowId}:${colId}`;
exports.cellKey = cellKey;
/** What somebody typed, as it is kept. `undefined` for an empty cell, which has no key. */
function toStoredCell(value, names) {
    const input = (0, values_1.readInput)(value);
    return input && 'f' in input ? { f: (0, formulaNames_1.storeFormula)(input.f, names()) } : input;
}
//# sourceMappingURL=stored.js.map