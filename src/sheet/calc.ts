// realtime-modules/src/sheet/calc.ts
//
// Works out formulas, and after a change only the ones the change reaches.
//
// Two rules decide what a formula means:
//
// - A column name reads the column's entries. A cell that totals its own
//   column is not an entry, so "=SUM(Cost)" can sit under the costs, and
//   "=[Cost] / SUM(Cost)" beside it is not halved by that total.
// - What depends on what is read from the formula's text, not from which way
//   an IF went. Every copy of the sheet then finds the same cycles, whichever
//   cell it happens to work out first.

import { compileFormula, isReadable, type Formula } from './formula';
import { ColumnNames } from './formulaNames';
import { ColumnEntries, type FormulaResult } from './functions';
import type { SheetCellRef, SheetError, SheetSnapshot } from './types';

const NOTHING: ReadonlySet<string> = new Set();
const CYCLE: SheetError = { error: 'cycle', message: 'This formula depends on its own result.' };

/** A cell with a formula. */
class FormulaCell {
    /** `undefined` until it is worked out. */
    result?: FormulaResult;
    readonly cells: ReadonlySet<string>;
    readonly columns: ReadonlySet<string>;

    constructor(readonly rowId: string, readonly colId: string, readonly formula: Formula | SheetError) {
        this.cells = isReadable(formula) ? formula.cells : NOTHING;
        this.columns = isReadable(formula) ? formula.columns : NOTHING;
    }

    /** A total of the column it stands in. */
    get ownTotal(): boolean {
        return this.columns.has(this.colId);
    }

    get settled(): boolean {
        return this.result !== undefined;
    }
}

/** A column read whole by at least one formula, or holding one. */
class WholeColumn {
    settled = false;
    entries?: ColumnEntries;
    /** The formulas among its entries. */
    readonly formulas = new Set<FormulaCell>();
    readonly readers = new Set<FormulaCell>();
}

type Item = FormulaCell | WholeColumn;

export interface CalcChange {
    /** Cells written, emptied, or gone or back with their row. */
    cells: readonly SheetCellRef[];
    /** Rows were added or removed. */
    rows: boolean;
}

class SheetCalc {
    private readonly names: ColumnNames;
    private readonly titles: ReadonlyMap<string, string>;
    /** A formula filled down a column is read once. */
    private readonly compiled = new Map<string, Formula | SheetError>();
    private readonly rows = new Map<string, Map<string, FormulaCell>>();
    private readonly columns = new Map<string, WholeColumn>();

    constructor(private snapshot: SheetSnapshot) {
        this.names = new ColumnNames(snapshot.columns);
        this.titles = new Map(snapshot.columns.map(({ id, title }) => [id, title]));
        for (const rowId of snapshot.rowIds) for (const { id } of snapshot.columns) this.link(rowId, id);
    }

    value(rowId: string, colId: string): FormulaResult {
        const cell = this.rows.get(rowId)?.get(colId);
        if (!cell) return this.snapshot.cell(rowId, colId)?.v ?? null;
        if (!cell.settled) this.settle(cell);
        return cell.result!;
    }

    /** Moves on to the next snapshot of the same sheet, forgetting only what the change reaches. */
    advance(next: SheetSnapshot, change: CalcChange): void {
        this.snapshot = next;
        for (const { rowId, colId } of change.cells) {
            this.unlink(rowId, colId);
            this.link(rowId, colId);
        }
        this.forget(change.cells, change.rows ? this.columns.keys() : []);
    }

    private column(colId: string): WholeColumn {
        let column = this.columns.get(colId);
        if (!column) this.columns.set(colId, (column = new WholeColumn()));
        return column;
    }

    private link(rowId: string, colId: string): void {
        const source = this.snapshot.cell(rowId, colId)?.f;
        if (source === undefined) return;
        let formula = this.compiled.get(source);
        if (!formula) this.compiled.set(source, (formula = compileFormula(source, this.names)));
        const cell = new FormulaCell(rowId, colId, formula);
        let row = this.rows.get(rowId);
        if (!row) this.rows.set(rowId, (row = new Map()));
        row.set(colId, cell);
        if (!cell.ownTotal) this.column(colId).formulas.add(cell);
        for (const read of cell.columns) this.column(read).readers.add(cell);
    }

    private unlink(rowId: string, colId: string): void {
        const row = this.rows.get(rowId);
        const cell = row?.get(colId);
        if (!row || !cell) return;
        row.delete(colId);
        if (row.size === 0) this.rows.delete(rowId);
        this.columns.get(colId)?.formulas.delete(cell);
        for (const read of cell.columns) this.columns.get(read)?.readers.delete(cell);
    }

    /**
     * Drops every result that can have changed. A formula without a result is
     * skipped: nothing that reads it can have one either.
     */
    private forget(changed: readonly SheetCellRef[], changedColumns: Iterable<string>): void {
        const queue: SheetCellRef[] = [...changed];
        const seen = new Set<string>();
        const drop = (cell: FormulaCell) => {
            if (!cell.settled) return;
            cell.result = undefined;
            queue.push(cell);
        };
        const dropColumn = (colId: string) => {
            const column = this.columns.get(colId);
            if (!column || seen.has(colId)) return;
            seen.add(colId);
            column.settled = false;
            column.entries = undefined;
            column.readers.forEach(drop);
        };
        for (const colId of changedColumns) dropColumn(colId);
        for (let ref = queue.pop(); ref; ref = queue.pop()) {
            const { rowId, colId } = ref;
            this.rows.get(rowId)?.forEach((cell) => {
                if (cell.cells.has(colId)) drop(cell);
            });
            if (!(ref instanceof FormulaCell && ref.ownTotal)) dropColumn(colId);
        }
    }

    private *needs(item: Item): Generator<Item> {
        if (item instanceof WholeColumn) {
            yield* item.formulas;
            return;
        }
        const row = this.rows.get(item.rowId);
        for (const colId of item.cells) {
            const cell = row?.get(colId);
            if (cell) yield cell;
        }
        for (const colId of item.columns) yield this.column(colId);
    }

    /**
     * Works out everything `start` needs, then `start`. Tarjan's algorithm
     * with its own stack: groups of items that need each other come out
     * whole, each group after the ones it needs, and a long chain of formulas
     * cannot overflow the call stack.
     */
    private settle(start: Item): void {
        interface Visit { item: Item; order: number; lowest: number; needs: Iterator<Item>; open: boolean; loops: boolean }
        const visits = new Map<Item, Visit>();
        const path: Visit[] = [];
        const open: Visit[] = [];
        const enter = (item: Item) => {
            const visit: Visit = { item, order: visits.size, lowest: visits.size, needs: this.needs(item), open: true, loops: false };
            visits.set(item, visit);
            path.push(visit);
            open.push(visit);
        };
        enter(start);
        while (path.length > 0) {
            const visit = path.at(-1)!;
            const step = visit.needs.next();
            if (!step.done) {
                const need = step.value;
                if (need.settled) continue;
                const met = visits.get(need);
                if (!met) enter(need);
                else if (met.open) {
                    visit.lowest = Math.min(visit.lowest, met.order);
                    if (met === visit) visit.loops = true;
                }
                continue;
            }
            path.pop();
            const back = path.at(-1);
            if (back) back.lowest = Math.min(back.lowest, visit.lowest);
            if (visit.lowest !== visit.order) continue;
            const group = open.splice(open.lastIndexOf(visit));
            const cycle = group.length > 1 || visit.loops;
            for (const member of group) {
                member.open = false;
                this.finish(member.item, cycle);
            }
        }
    }

    /** Everything `item` needs is worked out by now. */
    private finish(item: Item, cycle: boolean): void {
        if (item instanceof WholeColumn) {
            item.settled = true;
            return;
        }
        const { rowId, formula } = item;
        if (cycle) item.result = CYCLE;
        else if (!isReadable(formula)) item.result = formula;
        else {
            item.result = formula.run({
                cell: (colId) => this.value(rowId, colId),
                column: (colId) => this.entries(colId),
            });
        }
    }

    private entries(colId: string): ColumnEntries {
        const column = this.column(colId);
        if (!column.entries) {
            const values: FormulaResult[] = [];
            for (const rowId of this.snapshot.rowIds) {
                if (!this.rows.get(rowId)?.get(colId)?.ownTotal) values.push(this.value(rowId, colId));
            }
            column.entries = new ColumnEntries(this.titles.get(colId)!, values);
        }
        return column.entries;
    }
}

const calcs = new WeakMap<SheetSnapshot, SheetCalc>();

/** What a cell reads as: its value, or its formula worked out. A formula that cannot be is a `SheetError`; this never throws. */
export function evaluate(snapshot: SheetSnapshot, rowId: string, colId: string): FormulaResult {
    let calc = calcs.get(snapshot);
    if (!calc) calcs.set(snapshot, (calc = new SheetCalc(snapshot)));
    return calc.value(rowId, colId);
}

/**
 * Hands the results of one snapshot to the next, less what changed. Whoever
 * still holds the old snapshot can go on asking it: it starts again from its
 * own cells.
 */
export function carryResults(from: SheetSnapshot, to: SheetSnapshot, change: CalcChange): void {
    const calc = calcs.get(from);
    if (!calc) return;
    calcs.delete(from);
    calc.advance(to, change);
    calcs.set(to, calc);
}
