// realtime-modules/src/sheet/ops.ts
//
// What each op writes. One entry per op, all working through `SheetWriter`,
// which answers with the sheet as it stands after the ops before it.

import { uint53 } from 'lib0/random';
import { storeFormula, type ColumnNames } from './formulaNames';
import { inOrder, keysBetween, reorder } from './rowOrder';
import { COLUMN_PROPERTIES, cellKey, columnKey, goneKey, propertyKey, rowKey, toStoredCell, type StoredCell, type StoredColumn } from './stored';
import { MAX_SHEET_COLUMNS, MAX_SHEET_ROWS, SHEET_COLUMN_TYPES, type SheetCellRef, type SheetColumn, type SheetOp } from './types';

export interface SheetWriter {
    /** Whether a row or column is there and not deleted. */
    has(kind: 'row' | 'col', id: string): boolean;
    /** Live rows or columns and their places in the order. */
    places(kind: 'row' | 'col'): Map<string, string>;
    /** Live columns, in order. */
    columns(): SheetColumn[];
    names(): ColumnNames;
    /** Every cell with a formula. */
    formulas(): Iterable<SheetCellRef>;
    get(key: string): unknown;
    put(key: string, value: unknown): void;
    remove(key: string): void;
    /** Who is writing and when, for a cell. */
    stamp: { by: string; at: number };
    /** Reports the id of a new row or column. */
    inserted(id: string): void;
    /** Says once per op why something was not done. */
    refuse(message: string): void;
}

const newId = (kind: 'r' | 'c') => `${kind}_${uint53().toString(36)}`;

/** Places for `count` new rows or columns in front of `before`, or at the end. `undefined` when `before` is gone. */
function placesFor(existing: Map<string, string>, before: string | undefined, count: number): string[] | undefined {
    const order = inOrder(existing);
    const at = before === undefined ? order.length : order.indexOf(before);
    if (at === -1) return undefined;
    return keysBetween(existing.get(order[at - 1]!), before && existing.get(before), count);
}

/** The properties worth keeping, or the reason one of them cannot be. */
function readProperties(patch: Partial<SheetColumn>): Partial<StoredColumn> | string {
    const properties = Object.fromEntries(COLUMN_PROPERTIES.filter((name) => name in patch).map((name) => [name, patch[name]])) as Partial<StoredColumn>;
    if ('title' in properties) {
        properties.title = String(properties.title ?? '').trim();
        if (!properties.title) return 'A column needs a title.';
    }
    if ('type' in properties && !SHEET_COLUMN_TYPES.includes(properties.type!)) {
        return `"${properties.type}" is not a kind of column. Use ${SHEET_COLUMN_TYPES.join(', ')}.`;
    }
    return properties;
}

function removeCells(sheet: SheetWriter, rowIds: Iterable<string>, colIds: readonly string[]): void {
    for (const rowId of rowIds) {
        for (const colId of colIds) {
            const key = cellKey(rowId, colId);
            if (sheet.get(key) !== undefined) sheet.remove(key);
        }
    }
}

export const SHEET_OPS: { [K in SheetOp['op']]: (op: Extract<SheetOp, { op: K }>, sheet: SheetWriter) => void } = {
    set({ cells }, sheet) {
        const columns = new Map(sheet.columns().map((column) => [column.id, column]));
        let names: ColumnNames | undefined;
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
            const key = cellKey(rowId, colId);
            const old = sheet.get(key) as StoredCell | undefined;
            const cell = toStoredCell(value, () => (names ??= sheet.names()));
            if (!cell) {
                if (old) sheet.remove(key);
                continue;
            }
            // Writing back what is there would take the cell from whoever is
            // changing it at this moment.
            const same = old && ('f' in cell ? 'f' in old && old.f === cell.f : 'v' in old && old.v === cell.v);
            if (!same) sheet.put(key, { ...cell, ...sheet.stamp });
        }
    },

    'insert-rows'({ before, count }, sheet) {
        const rows = sheet.places('row');
        if (!Number.isInteger(count) || count < 1) return sheet.refuse('Say how many rows to add, as a whole number.');
        if (rows.size + count > MAX_SHEET_ROWS) return sheet.refuse(`A sheet holds at most ${MAX_SHEET_ROWS.toLocaleString('en')} rows.`);
        const places = placesFor(rows, before, count);
        if (!places) return sheet.refuse('The row to add before is no longer in the sheet.');
        for (const place of places) {
            const id = newId('r');
            sheet.put(rowKey(id), place);
            sheet.inserted(id);
        }
    },

    'delete-rows'({ rowIds }, sheet) {
        const live = rowIds.filter((id) => sheet.has('row', id));
        for (const id of live) sheet.put(goneKey(id), true);
        removeCells(sheet, live, [...sheet.places('col').keys()]);
    },

    'insert-column'({ before, column }, sheet) {
        const columns = sheet.places('col');
        if (columns.size >= MAX_SHEET_COLUMNS) return sheet.refuse(`A sheet holds at most ${MAX_SHEET_COLUMNS} columns.`);
        const properties = readProperties({ ...column, title: column.title });
        if (typeof properties === 'string') return sheet.refuse(properties);
        const places = placesFor(columns, before, 1);
        if (!places) return sheet.refuse('The column to add before is no longer in the sheet.');
        const id = newId('c');
        sheet.put(columnKey(id), { type: 'text', ...properties, place: places[0]! } satisfies Partial<StoredColumn>);
        sheet.inserted(id);
    },

    'update-column'({ colId, patch }, sheet) {
        if (!sheet.has('col', colId)) return sheet.refuse('That column is no longer in the sheet.');
        const properties = readProperties(patch);
        if (typeof properties === 'string') return sheet.refuse(properties);
        if (properties.title !== undefined) {
            // A formula can have named this column before the column was there,
            // and still holds the title. It gets the id now, or the rename
            // would break it.
            const names = sheet.names();
            for (const { rowId, colId: formulaColumn } of sheet.formulas()) {
                const key = cellKey(rowId, formulaColumn);
                const cell = sheet.get(key) as StoredCell | undefined;
                if (!cell || !('f' in cell)) continue;
                const f = storeFormula(cell.f, names);
                if (f !== cell.f) sheet.put(key, { ...cell, f });
            }
        }
        for (const name of COLUMN_PROPERTIES) {
            if (name in properties) sheet.put(propertyKey(colId, name), properties[name] ?? null);
        }
    },

    'delete-column'({ colId }, sheet) {
        if (!sheet.has('col', colId)) return;
        sheet.put(goneKey(colId), true);
        removeCells(sheet, sheet.places('row').keys(), [colId]);
    },

    'apply-order'({ rowIds }, sheet) {
        // Every listed row is written, moved or not: two sorts at the same
        // moment then end as one of them, never as a mix.
        for (const [id, place] of reorder(sheet.places('row'), rowIds)) sheet.put(rowKey(id), place);
    },
};
