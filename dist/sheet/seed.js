"use strict";
// realtime-modules/src/sheet/seed.ts
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedSheet = seedSheet;
const Y = __importStar(require("yjs"));
const sha256_1 = require("lib0/hash/sha256");
const string_1 = require("lib0/string");
const formulaNames_1 = require("./formulaNames");
const rowOrder_1 = require("./rowOrder");
const stored_1 = require("./stored");
const types_1 = require("./types");
/**
 * Fills an empty sheet. Returns false, and changes nothing, when the sheet
 * already has something in it.
 *
 * Two servers, or two browsers that both open the document before it has
 * arrived, can seed at once. Each writes the very same update, because the
 * update's author is a number worked out from the content, so Yjs takes the
 * second for a copy of the first: no doubled rows, and an edit made on top of
 * one copy is not overwritten by the other.
 *
 * It is not an undo step: undoing your first edit cannot empty the sheet.
 */
function seedSheet(ydoc, seed, name = stored_1.DEFAULT_SHEET_NAME) {
    if (ydoc.getMap(name).size > 0)
        return false;
    const columns = seed.columns.slice(0, types_1.MAX_SHEET_COLUMNS).map((column, i) => ({
        ...column,
        id: `c${i + 1}`,
        title: column.title.trim() || `Column ${i + 1}`,
    }));
    const rows = seed.rows.slice(0, types_1.MAX_SHEET_ROWS);
    const names = new formulaNames_1.ColumnNames(columns);
    const draft = new Y.Doc();
    const hash = (0, sha256_1.digest)((0, string_1.encodeUtf8)(JSON.stringify([name, columns, rows])));
    draft.clientID = new DataView(hash.buffer, hash.byteOffset).getUint32(0);
    draft.transact(() => {
        const root = draft.getMap(name);
        const columnPlaces = (0, rowOrder_1.firstKeys)(columns.length);
        columns.forEach(({ id, ...column }, i) => root.set((0, stored_1.columnKey)(id), { ...column, place: columnPlaces[i] }));
        const rowPlaces = (0, rowOrder_1.firstKeys)(rows.length);
        rows.forEach((values, r) => {
            const rowId = `r${r + 1}`;
            root.set((0, stored_1.rowKey)(rowId), rowPlaces[r]);
            columns.forEach(({ id }, c) => {
                const cell = (0, stored_1.toStoredCell)(values[c] ?? null, () => names);
                if (cell)
                    root.set((0, stored_1.cellKey)(rowId, id), cell);
            });
        });
    });
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(draft));
    draft.destroy();
    return true;
}
//# sourceMappingURL=seed.js.map