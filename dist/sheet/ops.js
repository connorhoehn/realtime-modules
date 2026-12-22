"use strict";
// realtime-modules/src/sheet/ops.ts
//
// What each op writes. One entry per op, all working through `SheetWriter`,
// which answers with the sheet as it stands after the ops before it.
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHEET_OPS = void 0;
const random_1 = require("lib0/random");
const formulaNames_1 = require("./formulaNames");
const rowOrder_1 = require("./rowOrder");
const stored_1 = require("./stored");
const types_1 = require("./types");
const newId = (kind) => `${kind}_${(0, random_1.uint53)().toString(36)}`;
/** Places for `count` new rows or columns in front of `before`, or at the end. `undefined` when `before` is gone. */
function placesFor(existing, before, count) {
    const order = (0, rowOrder_1.inOrder)(existing);
    const at = before === undefined ? order.length : order.indexOf(before);
    if (at === -1)
        return undefined;
    return (0, rowOrder_1.keysBetween)(existing.get(order[at - 1]), before && existing.get(before), count);
}
/** The properties worth keeping, or the reason one of them cannot be. */
function readProperties(patch) {
    const properties = Object.fromEntries(stored_1.COLUMN_PROPERTIES.filter((name) => name in patch).map((name) => [name, patch[name]]));
    if ('title' in properties) {
        properties.title = String(properties.title ?? '').trim();
        if (!properties.title)
            return 'A column needs a title.';
    }
    if ('type' in properties && !types_1.SHEET_COLUMN_TYPES.includes(properties.type)) {
        return `"${properties.type}" is not a kind of column. Use ${types_1.SHEET_COLUMN_TYPES.join(', ')}.`;
    }
    return properties;
}
function removeCells(sheet, rowIds, colIds) {
    for (const rowId of rowIds) {
        for (const colId of colIds) {
            const key = (0, stored_1.cellKey)(rowId, colId);
            if (sheet.get(key) !== undefined)
                sheet.remove(key);
        }
    }
}
exports.SHEET_OPS = {
    set({ cells }, sheet) {
        const columns = new Map(sheet.columns().map((column) => [column.id, column]));
        let names;
        for (const { rowId, colId, value } of cells) {
            const column = columns.get(colId);
            if (!column || !sheet.has('row', rowId)) {
                sheet.refuse(column ? 'That row is no longer in the sheet.' : 'That column is no longer in the sheet.');
                continue;
            }
            if (column.readOnly) {
                sheet.refuse(`"${column.title}" is read-only.`);
                continue;
            }
            const key = (0, stored_1.cellKey)(rowId, colId);
            const old = sheet.get(key);
            const cell = (0, stored_1.toStoredCell)(value, () => (names ??= sheet.names()));
            if (!cell) {
                if (old)
                    sheet.remove(key);
                continue;
            }
            // Writing back what is there would take the cell from whoever is
            // changing it at this moment.
            const same = old && ('f' in cell ? 'f' in old && old.f === cell.f : 'v' in old && old.v === cell.v);
            if (!same)
                sheet.put(key, { ...cell, ...sheet.stamp });
        }
    },
    'insert-rows'({ before, count }, sheet) {
        const rows = sheet.places('row');
        if (!Number.isInteger(count) || count < 1)
            return sheet.refuse('Say how many rows to add, as a whole number.');
        if (rows.size + count > types_1.MAX_SHEET_ROWS)
            return sheet.refuse(`A sheet holds at most ${types_1.MAX_SHEET_ROWS.toLocaleString('en')} rows.`);
        const places = placesFor(rows, before, count);
        if (!places)
            return sheet.refuse('The row to add before is no longer in the sheet.');
        for (const place of places) {
            const id = newId('r');
            sheet.put((0, stored_1.rowKey)(id), place);
            sheet.inserted(id);
        }
    },
    'delete-rows'({ rowIds }, sheet) {
        const live = rowIds.filter((id) => sheet.has('row', id));
        for (const id of live)
            sheet.put((0, stored_1.goneKey)(id), true);
        removeCells(sheet, live, [...sheet.places('col').keys()]);
    },
    'insert-column'({ before, column }, sheet) {
        const columns = sheet.places('col');
        if (columns.size >= types_1.MAX_SHEET_COLUMNS)
            return sheet.refuse(`A sheet holds at most ${types_1.MAX_SHEET_COLUMNS} columns.`);
        const properties = readProperties({ ...column, title: column.title });
        if (typeof properties === 'string')
            return sheet.refuse(properties);
        const places = placesFor(columns, before, 1);
        if (!places)
            return sheet.refuse('The column to add before is no longer in the sheet.');
        const id = newId('c');
        sheet.put((0, stored_1.columnKey)(id), { type: 'text', ...properties, place: places[0] });
        sheet.inserted(id);
    },
    'update-column'({ colId, patch }, sheet) {
        if (!sheet.has('col', colId))
            return sheet.refuse('That column is no longer in the sheet.');
        const properties = readProperties(patch);
        if (typeof properties === 'string')
            return sheet.refuse(properties);
        if (properties.title !== undefined) {
            // A formula can have named this column before the column was there,
            // and still holds the title. It gets the id now, or the rename
            // would break it.
            const names = sheet.names();
            for (const { rowId, colId: formulaColumn } of sheet.formulas()) {
                const key = (0, stored_1.cellKey)(rowId, formulaColumn);
                const cell = sheet.get(key);
                if (!cell || !('f' in cell))
                    continue;
                const f = (0, formulaNames_1.storeFormula)(cell.f, names);
                if (f !== cell.f)
                    sheet.put(key, { ...cell, f });
            }
        }
        for (const name of stored_1.COLUMN_PROPERTIES) {
            if (name in properties)
                sheet.put((0, stored_1.propertyKey)(colId, name), properties[name] ?? null);
        }
    },
    'delete-column'({ colId }, sheet) {
        if (!sheet.has('col', colId))
            return;
        sheet.put((0, stored_1.goneKey)(colId), true);
        removeCells(sheet, sheet.places('row').keys(), [colId]);
    },
    'apply-order'({ rowIds }, sheet) {
        // Every listed row is written, moved or not: two sorts at the same
        // moment then end as one of them, never as a mix.
        for (const [id, place] of (0, rowOrder_1.reorder)(sheet.places('row'), rowIds))
            sheet.put((0, stored_1.rowKey)(id), place);
    },
};
//# sourceMappingURL=ops.js.map