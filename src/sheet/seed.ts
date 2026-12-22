// realtime-modules/src/sheet/seed.ts

import * as Y from 'yjs';
import { digest } from 'lib0/hash/sha256';
import { encodeUtf8 } from 'lib0/string';
import { ColumnNames } from './formulaNames';
import { firstKeys } from './rowOrder';
import { DEFAULT_SHEET_NAME, cellKey, columnKey, rowKey, toStoredCell, type StoredColumn } from './stored';
import { MAX_SHEET_COLUMNS, MAX_SHEET_ROWS, type SheetSeed } from './types';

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
export function seedSheet(ydoc: Y.Doc, seed: SheetSeed, name: string = DEFAULT_SHEET_NAME): boolean {
    if (ydoc.getMap(name).size > 0) return false;
    const columns = seed.columns.slice(0, MAX_SHEET_COLUMNS).map((column, i) => ({
        ...column,
        id: `c${i + 1}`,
        title: column.title.trim() || `Column ${i + 1}`,
    }));
    const rows = seed.rows.slice(0, MAX_SHEET_ROWS);
    const names = new ColumnNames(columns);

    const draft = new Y.Doc();
    const hash: Uint8Array = digest(encodeUtf8(JSON.stringify([name, columns, rows])));
    draft.clientID = new DataView(hash.buffer, hash.byteOffset).getUint32(0);
    draft.transact(() => {
        const root = draft.getMap(name);
        const columnPlaces = firstKeys(columns.length);
        columns.forEach(({ id, ...column }, i) => root.set(columnKey(id), { ...column, place: columnPlaces[i]! } satisfies StoredColumn));
        const rowPlaces = firstKeys(rows.length);
        rows.forEach((values, r) => {
            const rowId = `r${r + 1}`;
            root.set(rowKey(rowId), rowPlaces[r]!);
            columns.forEach(({ id }, c) => {
                const cell = toStoredCell(values[c] ?? null, () => names);
                if (cell) root.set(cellKey(rowId, id), cell);
            });
        });
    });
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(draft));
    draft.destroy();
    return true;
}
