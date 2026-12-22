// realtime-modules/src/sheet/document.ts
//
// A sheet in a Y.Doc, opened: reads the document into snapshots, applies ops,
// and keeps one person's undo. It creates no provider and no socket. Whatever
// owns the Y.Doc (`useYjsDoc` in a browser, the document service on a server)
// carries the changes.

import * as Y from 'yjs';
import { carryResults } from './calc';
import { ColumnNames, showFormula } from './formulaNames';
import { SHEET_OPS, type SheetWriter } from './ops';
import { inOrder } from './rowOrder';
import { COLUMN_PROPERTIES, DEFAULT_SHEET_NAME, cellKey, columnKey, propertyKey, type StoredCell, type StoredColumn } from './stored';
import type { SheetApplyResult, SheetCell, SheetCellRef, SheetChange, SheetColumn, SheetOp, SheetSnapshot } from './types';
import { READ_AS } from './values';

/** What a sheet with nothing in it reads as, and what a host shows before the document has arrived. */
export const EMPTY_SNAPSHOT: SheetSnapshot = { columns: [], rowIds: [], cell: () => undefined };

export interface Sheet {
    /** The sheet now. The same object until something changes. */
    snapshot(): SheetSnapshot;
    /**
     * Applies the ops in order, as one change and one undo step. What cannot
     * be done (a read-only column, a row somebody has deleted) is refused with
     * a reason, and the rest still happens.
     */
    apply(ops: SheetOp[], actor: string): SheetApplyResult;
    /** Called once per change, whoever made it. Returns the way to stop. */
    observe(callback: (change: SheetChange) => void): () => void;
    /** Undoes what was applied through this handle and nothing else, so each person needs a handle of their own. */
    undoManager: Y.UndoManager;
    destroy(): void;
}

class SheetDocument implements Sheet {
    readonly undoManager: Y.UndoManager;

    /** Every row and column there is, deleted ones included, with its place in the order. */
    private readonly allPlaces = { row: new Map<string, string>(), col: new Map<string, string>() };
    private readonly allColumns = new Map<string, StoredColumn>();
    private readonly gone = new Set<string>();
    /** What the cells read as, by row. Snapshots share these maps, so a change copies the rows it touches. */
    private cells: ReadonlyMap<string, ReadonlyMap<string, SheetCell>> = new Map();

    private liveRows: ReadonlySet<string> = new Set();
    private liveColumns: ReadonlySet<string> = new Set();
    private current = EMPTY_SNAPSHOT;
    private readonly observers = new Set<(change: SheetChange) => void>();
    /** Who is at this handle: the last one to apply through it. */
    private person?: string;

    constructor(private readonly root: Y.Map<unknown>) {
        this.read([...root.keys()]);
        root.observe(this.onChange);
        this.undoManager = new Y.UndoManager(root, {
            trackedOrigins: new Set([this]),
            // Every change is a step of its own.
            captureTimeout: 0,
            deleteFilter: (item) => !this.holdsWorkOfOthers(item.parentSub),
        });
    }

    readonly snapshot = (): SheetSnapshot => this.current;

    readonly observe = (callback: (change: SheetChange) => void): (() => void) => {
        this.observers.add(callback);
        return () => {
            this.observers.delete(callback);
        };
    };

    destroy(): void {
        this.root.unobserve(this.onChange);
        this.undoManager.destroy();
        this.observers.clear();
    }

    // ---- Writing ------------------------------------------------------------

    readonly apply = (ops: SheetOp[], actor: string): SheetApplyResult => {
        this.person = actor;
        const result: SheetApplyResult = { inserted: [], refused: [] };
        const stamp = { by: actor, at: Date.now() };
        this.root.doc!.transact(() => {
            ops.forEach((op, index) => {
                const reasons = new Set<string>();
                const sheet: SheetWriter = {
                    has: (kind, id) => this.allPlaces[kind].has(id) && !this.gone.has(id),
                    places: (kind) => this.places(kind),
                    columns: () => this.columns(),
                    names: () => this.names(),
                    formulas: () => this.formulas(),
                    get: (key) => this.root.get(key),
                    put: (key, value) => {
                        this.root.set(key, value);
                        this.readStructure(key);
                    },
                    remove: (key) => this.root.delete(key),
                    stamp,
                    inserted: (id) => result.inserted.push(id),
                    refuse: (message) => reasons.add(message),
                };
                // The ops can come from an agent, so the name is checked too.
                if (Object.hasOwn(SHEET_OPS, op.op)) (SHEET_OPS[op.op] as (op: SheetOp, sheet: SheetWriter) => void)(op, sheet);
                else reasons.add(`A sheet has no change called "${op.op}".`);
                for (const message of reasons) result.refused.push({ op: index, message });
            });
        }, this);
        return result;
    };

    /**
     * Undoing "add a row" would take away what somebody else has written in
     * it since, and undo only ever takes back your own work: that row stays.
     */
    private holdsWorkOfOthers(key: string | null): boolean {
        const [kind, id, property] = (key ?? '').split(':');
        const theirs = (cell?: SheetCell) => cell?.by !== undefined && cell.by !== this.person;
        if (kind === 'row') return [...(this.cells.get(id!)?.values() ?? [])].some(theirs);
        if (kind === 'col' && property === undefined) return [...this.cells.values()].some((row) => theirs(row.get(id!)));
        return false;
    }

    // ---- Reading ------------------------------------------------------------

    private readonly onChange = (event: Y.YMapEvent<unknown>, transaction: Y.Transaction): void => {
        const cells = this.read([...event.keysChanged] as string[]);
        const local = transaction.origin === this || transaction.origin === this.undoManager;
        for (const callback of this.observers) callback({ snapshot: this.current, cells, local });
    };

    /** Reads the changed keys and makes the next snapshot. Returns the cells the change reached. */
    private read(keys: readonly string[]): SheetCellRef[] {
        const before = this.current;
        const reached: SheetCellRef[] = [];
        for (const key of keys) {
            const [kind, id, colId] = key.split(':');
            if (kind === 'cell') reached.push({ rowId: id!, colId: colId! });
            else this.readStructure(key);
        }
        if (reached.length === keys.length) {
            // Only cells: the rows, the columns and their order are the ones we have.
            this.readCells(reached);
            this.current = this.makeSnapshot(before.columns, before.rowIds);
            carryResults(before, this.current, { cells: reached, rows: false });
            return reached;
        }

        const columns = this.columns();
        const old = new Map(before.columns.map((column) => [column.id, column]));
        const retyped = new Set(columns.filter(({ id, type }) => old.get(id)?.type !== type).map(({ id }) => id));
        // A formula shows titles, so it can read differently when one changes, comes or goes.
        const renamed = columns.length !== old.size || columns.some(({ id, title }) => old.get(id)?.title !== title);
        this.readCells([...reached, ...this.cellsWhere((cell, colId) => retyped.has(colId) || (renamed && cell.f !== undefined))]);

        const rowIds = inOrder(this.places('row'));
        const wasRow = this.liveRows;
        this.liveRows = new Set(rowIds);
        this.liveColumns = new Set(columns.map(({ id }) => id));
        const cameOrWent = [...before.rowIds.filter((id) => !this.liveRows.has(id)), ...rowIds.filter((id) => !wasRow.has(id))];
        const changed = new Set(keys);
        for (const rowId of cameOrWent) {
            this.cells.get(rowId)?.forEach((_, colId) => {
                if (!changed.has(cellKey(rowId, colId))) reached.push({ rowId, colId });
            });
        }

        const sameList = <T>(a: T[], b: T[]) => (a.length === b.length && a.every((item, i) => item === b[i]) ? a : b);
        this.current = this.makeSnapshot(sameList(before.columns, columns), sameList(before.rowIds, rowIds));
        // Any formula can come out differently after a column change, so then they all start again.
        if (!renamed && retyped.size === 0) carryResults(before, this.current, { cells: reached, rows: cameOrWent.length > 0 });
        return reached;
    }

    /** Holds on to the maps as they are now; a later change makes new ones. */
    private makeSnapshot(columns: SheetColumn[], rowIds: string[]): SheetSnapshot {
        const { cells, liveRows, liveColumns } = this;
        return {
            columns,
            rowIds,
            cell: (rowId, colId) => (liveRows.has(rowId) && liveColumns.has(colId) ? cells.get(rowId)?.get(colId) : undefined),
        };
    }

    /** Brings the rows, columns and marks up to date with one key. */
    private readStructure(key: string): void {
        const [kind, id] = key.split(':') as [string, string];
        if (kind === 'gone') {
            if (this.root.has(key)) this.gone.add(id);
            else this.gone.delete(id);
        } else if (kind === 'row') {
            const place = this.root.get(key) as string | undefined;
            if (place === undefined) this.allPlaces.row.delete(id);
            else this.allPlaces.row.set(id, place);
        } else if (kind === 'col') {
            const made = this.root.get(columnKey(id)) as StoredColumn | undefined;
            if (!made) {
                this.allPlaces.col.delete(id);
                this.allColumns.delete(id);
                return;
            }
            const changed = COLUMN_PROPERTIES.map((name) => [name, this.root.get(propertyKey(id, name))] as const).filter(([, value]) => value !== undefined);
            const column = Object.fromEntries(Object.entries({ ...made, ...Object.fromEntries(changed) }).filter(([, value]) => value !== null));
            this.allPlaces.col.set(id, made.place);
            this.allColumns.set(id, column as StoredColumn);
        }
    }

    private places(kind: 'row' | 'col'): Map<string, string> {
        return new Map([...this.allPlaces[kind]].filter(([id]) => !this.gone.has(id)));
    }

    /** Live columns in order. A column that reads as it did is the same object as before. */
    private columns(): SheetColumn[] {
        const before = new Map(this.current.columns.map((column) => [column.id, column]));
        const taken = new Set<string>();
        return inOrder(this.places('col')).map((id) => {
            const { place: _, ...stored } = this.allColumns.get(id)!;
            let title = stored.title;
            // Two people can add a "Cost" at the same moment. The second reads
            // "Cost 2" for everybody until one of them is renamed.
            for (let n = 2; taken.has(title.toLowerCase()); n++) title = `${stored.title} ${n}`;
            taken.add(title.toLowerCase());
            const column: SheetColumn = { id, ...stored, title };
            const old = before.get(id);
            return old && JSON.stringify(old) === JSON.stringify(column) ? old : column;
        });
    }

    /** Titles for reading and showing formulas. A deleted column is shown under the one it had. */
    private names(): ColumnNames {
        const retired = [...this.allColumns].filter(([id]) => this.gone.has(id)).map(([id, { title }]) => ({ id, title }));
        return new ColumnNames(this.columns(), retired);
    }

    private *cellsWhere(wanted: (cell: SheetCell, colId: string) => boolean): Generator<SheetCellRef> {
        for (const [rowId, row] of this.cells) {
            for (const [colId, cell] of row) if (wanted(cell, colId)) yield { rowId, colId };
        }
    }

    private formulas(): Iterable<SheetCellRef> {
        return this.cellsWhere((cell) => cell.f !== undefined);
    }

    private readCells(refs: readonly SheetCellRef[]): void {
        if (refs.length === 0) return;
        const names = this.names();
        const cells = new Map(this.cells);
        const copies = new Map<string, Map<string, SheetCell>>();
        for (const { rowId, colId } of refs) {
            let row = copies.get(rowId);
            if (!row) {
                copies.set(rowId, (row = new Map(cells.get(rowId))));
                cells.set(rowId, row);
            }
            const stored = this.root.get(cellKey(rowId, colId)) as StoredCell | undefined;
            if (stored) row.set(colId, this.readCell(stored, colId, names));
            else row.delete(colId);
        }
        for (const [rowId, row] of copies) if (row.size === 0) cells.delete(rowId);
        this.cells = cells;
    }

    private readCell(stored: StoredCell, colId: string, names: ColumnNames): SheetCell {
        const { by, at } = stored;
        return {
            ...('f' in stored
                ? { v: null, f: showFormula(stored.f, names) }
                : { v: READ_AS[this.allColumns.get(colId)?.type ?? 'text'](stored.v) }),
            ...(by !== undefined && { by }),
            ...(at !== undefined && { at }),
        };
    }
}

/**
 * Opens the sheet called `name` in a document. Two sheets in one document need
 * two names. Opening writes nothing, so it is safe before the document has
 * arrived from the server.
 */
export function openSheet(ydoc: Y.Doc, name: string = DEFAULT_SHEET_NAME): Sheet {
    return new SheetDocument(ydoc.getMap(name));
}
