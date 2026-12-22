"use strict";
// realtime-modules/src/sheet/document.ts
//
// A sheet in a Y.Doc, opened: reads the document into snapshots, applies ops,
// and keeps one person's undo. It creates no provider and no socket. Whatever
// owns the Y.Doc (`useYjsDoc` in a browser, the document service on a server)
// carries the changes.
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
exports.EMPTY_SNAPSHOT = void 0;
exports.openSheet = openSheet;
const Y = __importStar(require("yjs"));
const calc_1 = require("./calc");
const formulaNames_1 = require("./formulaNames");
const ops_1 = require("./ops");
const rowOrder_1 = require("./rowOrder");
const stored_1 = require("./stored");
const values_1 = require("./values");
/** What a sheet with nothing in it reads as, and what a host shows before the document has arrived. */
exports.EMPTY_SNAPSHOT = { columns: [], rowIds: [], cell: () => undefined };
class SheetDocument {
    root;
    undoManager;
    /** Every row and column there is, deleted ones included, with its place in the order. */
    allPlaces = { row: new Map(), col: new Map() };
    allColumns = new Map();
    gone = new Set();
    /** What the cells read as, by row. Snapshots share these maps, so a change copies the rows it touches. */
    cells = new Map();
    liveRows = new Set();
    liveColumns = new Set();
    current = exports.EMPTY_SNAPSHOT;
    observers = new Set();
    /** Who is at this handle: the last one to apply through it. */
    person;
    constructor(root) {
        this.root = root;
        this.read([...root.keys()]);
        root.observe(this.onChange);
        this.undoManager = new Y.UndoManager(root, {
            trackedOrigins: new Set([this]),
            // Every change is a step of its own.
            captureTimeout: 0,
            deleteFilter: (item) => !this.holdsWorkOfOthers(item.parentSub),
        });
    }
    snapshot = () => this.current;
    observe = (callback) => {
        this.observers.add(callback);
        return () => {
            this.observers.delete(callback);
        };
    };
    destroy() {
        this.root.unobserve(this.onChange);
        this.undoManager.destroy();
        this.observers.clear();
    }
    // ---- Writing ------------------------------------------------------------
    apply = (ops, actor) => {
        this.person = actor;
        const result = { inserted: [], refused: [] };
        const stamp = { by: actor, at: Date.now() };
        this.root.doc.transact(() => {
            ops.forEach((op, index) => {
                const reasons = new Set();
                const sheet = {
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
                if (Object.hasOwn(ops_1.SHEET_OPS, op.op))
                    ops_1.SHEET_OPS[op.op](op, sheet);
                else
                    reasons.add(`A sheet has no change called "${op.op}".`);
                for (const message of reasons)
                    result.refused.push({ op: index, message });
            });
        }, this);
        return result;
    };
    /**
     * Undoing "add a row" would take away what somebody else has written in
     * it since, and undo only ever takes back your own work: that row stays.
     */
    holdsWorkOfOthers(key) {
        const [kind, id, property] = (key ?? '').split(':');
        const theirs = (cell) => cell?.by !== undefined && cell.by !== this.person;
        if (kind === 'row')
            return [...(this.cells.get(id)?.values() ?? [])].some(theirs);
        if (kind === 'col' && property === undefined)
            return [...this.cells.values()].some((row) => theirs(row.get(id)));
        return false;
    }
    // ---- Reading ------------------------------------------------------------
    onChange = (event, transaction) => {
        const cells = this.read([...event.keysChanged]);
        const local = transaction.origin === this || transaction.origin === this.undoManager;
        for (const callback of this.observers)
            callback({ snapshot: this.current, cells, local });
    };
    /** Reads the changed keys and makes the next snapshot. Returns the cells the change reached. */
    read(keys) {
        const before = this.current;
        const reached = [];
        for (const key of keys) {
            const [kind, id, colId] = key.split(':');
            if (kind === 'cell')
                reached.push({ rowId: id, colId: colId });
            else
                this.readStructure(key);
        }
        if (reached.length === keys.length) {
            // Only cells: the rows, the columns and their order are the ones we have.
            this.readCells(reached);
            this.current = this.makeSnapshot(before.columns, before.rowIds);
            (0, calc_1.carryResults)(before, this.current, { cells: reached, rows: false });
            return reached;
        }
        const columns = this.columns();
        const old = new Map(before.columns.map((column) => [column.id, column]));
        const retyped = new Set(columns.filter(({ id, type }) => old.get(id)?.type !== type).map(({ id }) => id));
        // A formula shows titles, so it can read differently when one changes, comes or goes.
        const renamed = columns.length !== old.size || columns.some(({ id, title }) => old.get(id)?.title !== title);
        this.readCells([...reached, ...this.cellsWhere((cell, colId) => retyped.has(colId) || (renamed && cell.f !== undefined))]);
        const rowIds = (0, rowOrder_1.inOrder)(this.places('row'));
        const wasRow = this.liveRows;
        this.liveRows = new Set(rowIds);
        this.liveColumns = new Set(columns.map(({ id }) => id));
        const cameOrWent = [...before.rowIds.filter((id) => !this.liveRows.has(id)), ...rowIds.filter((id) => !wasRow.has(id))];
        const changed = new Set(keys);
        for (const rowId of cameOrWent) {
            this.cells.get(rowId)?.forEach((_, colId) => {
                if (!changed.has((0, stored_1.cellKey)(rowId, colId)))
                    reached.push({ rowId, colId });
            });
        }
        const sameList = (a, b) => (a.length === b.length && a.every((item, i) => item === b[i]) ? a : b);
        this.current = this.makeSnapshot(sameList(before.columns, columns), sameList(before.rowIds, rowIds));
        // Any formula can come out differently after a column change, so then they all start again.
        if (!renamed && retyped.size === 0)
            (0, calc_1.carryResults)(before, this.current, { cells: reached, rows: cameOrWent.length > 0 });
        return reached;
    }
    /** Holds on to the maps as they are now; a later change makes new ones. */
    makeSnapshot(columns, rowIds) {
        const { cells, liveRows, liveColumns } = this;
        return {
            columns,
            rowIds,
            cell: (rowId, colId) => (liveRows.has(rowId) && liveColumns.has(colId) ? cells.get(rowId)?.get(colId) : undefined),
        };
    }
    /** Brings the rows, columns and marks up to date with one key. */
    readStructure(key) {
        const [kind, id] = key.split(':');
        if (kind === 'gone') {
            if (this.root.has(key))
                this.gone.add(id);
            else
                this.gone.delete(id);
        }
        else if (kind === 'row') {
            const place = this.root.get(key);
            if (place === undefined)
                this.allPlaces.row.delete(id);
            else
                this.allPlaces.row.set(id, place);
        }
        else if (kind === 'col') {
            const made = this.root.get((0, stored_1.columnKey)(id));
            if (!made) {
                this.allPlaces.col.delete(id);
                this.allColumns.delete(id);
                return;
            }
            const changed = stored_1.COLUMN_PROPERTIES.map((name) => [name, this.root.get((0, stored_1.propertyKey)(id, name))]).filter(([, value]) => value !== undefined);
            const column = Object.fromEntries(Object.entries({ ...made, ...Object.fromEntries(changed) }).filter(([, value]) => value !== null));
            this.allPlaces.col.set(id, made.place);
            this.allColumns.set(id, column);
        }
    }
    places(kind) {
        return new Map([...this.allPlaces[kind]].filter(([id]) => !this.gone.has(id)));
    }
    /** Live columns in order. A column that reads as it did is the same object as before. */
    columns() {
        const before = new Map(this.current.columns.map((column) => [column.id, column]));
        const taken = new Set();
        return (0, rowOrder_1.inOrder)(this.places('col')).map((id) => {
            const { place: _, ...stored } = this.allColumns.get(id);
            let title = stored.title;
            // Two people can add a "Cost" at the same moment. The second reads
            // "Cost 2" for everybody until one of them is renamed.
            for (let n = 2; taken.has(title.toLowerCase()); n++)
                title = `${stored.title} ${n}`;
            taken.add(title.toLowerCase());
            const column = { id, ...stored, title };
            const old = before.get(id);
            return old && JSON.stringify(old) === JSON.stringify(column) ? old : column;
        });
    }
    /** Titles for reading and showing formulas. A deleted column is shown under the one it had. */
    names() {
        const retired = [...this.allColumns].filter(([id]) => this.gone.has(id)).map(([id, { title }]) => ({ id, title }));
        return new formulaNames_1.ColumnNames(this.columns(), retired);
    }
    *cellsWhere(wanted) {
        for (const [rowId, row] of this.cells) {
            for (const [colId, cell] of row)
                if (wanted(cell, colId))
                    yield { rowId, colId };
        }
    }
    formulas() {
        return this.cellsWhere((cell) => cell.f !== undefined);
    }
    readCells(refs) {
        if (refs.length === 0)
            return;
        const names = this.names();
        const cells = new Map(this.cells);
        const copies = new Map();
        for (const { rowId, colId } of refs) {
            let row = copies.get(rowId);
            if (!row) {
                copies.set(rowId, (row = new Map(cells.get(rowId))));
                cells.set(rowId, row);
            }
            const stored = this.root.get((0, stored_1.cellKey)(rowId, colId));
            if (stored)
                row.set(colId, this.readCell(stored, colId, names));
            else
                row.delete(colId);
        }
        for (const [rowId, row] of copies)
            if (row.size === 0)
                cells.delete(rowId);
        this.cells = cells;
    }
    readCell(stored, colId, names) {
        const { by, at } = stored;
        return {
            ...('f' in stored
                ? { v: null, f: (0, formulaNames_1.showFormula)(stored.f, names) }
                : { v: values_1.READ_AS[this.allColumns.get(colId)?.type ?? 'text'](stored.v) }),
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
function openSheet(ydoc, name = stored_1.DEFAULT_SHEET_NAME) {
    return new SheetDocument(ydoc.getMap(name));
}
//# sourceMappingURL=document.js.map