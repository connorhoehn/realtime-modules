// realtime-modules/src/sheet/view.ts
//
// One person's own sort, filter and search. It picks and orders row ids and
// writes nothing: sorting never moves a row under somebody else's cursor.
// "Apply for everyone" is the `apply-order` op.

import { evaluate } from './calc';
import type { FormulaResult } from './functions';
import type { SheetFilter, SheetFilterOp, SheetSnapshot, SheetView } from './types';
import { compareValues, isSheetError, sortValues, valueText, type Comparison } from './values';

export const EMPTY_VIEW: SheetView = { sort: [], filters: [], query: '' };

const textOf = (value: FormulaResult): string => (isSheetError(value) ? '' : valueText(value));
const contains = (value: FormulaResult, text: string): boolean => textOf(value).toLowerCase().includes(text.trim().toLowerCase());
const isEmpty = (value: FormulaResult): boolean => value === null || value === '';

type FilterValue = NonNullable<SheetFilter['value']>;
const listed = (wanted: FilterValue): (string | number)[] => (Array.isArray(wanted) ? wanted : [wanted]);

/** An empty cell is only itself: it is not less than 5, and it is "not done". */
const compares =
    (op: Comparison, whenEmpty: (wanted: string | number) => boolean) =>
    (value: FormulaResult, wanted: FilterValue): boolean =>
        listed(wanted).some((one) => (isEmpty(value) ? whenEmpty(one) : !isSheetError(value) && compareValues(op, value, one) === true));

const is = compares('=', (wanted) => wanted === '');

const FILTERS: Record<SheetFilterOp, (value: FormulaResult, wanted: FilterValue) => boolean> = {
    is,
    'is-not': (value, wanted) => !is(value, wanted),
    'one-of': is,
    contains: (value, wanted) => listed(wanted).some((one) => contains(value, String(one))),
    gt: compares('>', () => false),
    lt: compares('<', () => false),
    empty: isEmpty,
    'not-empty': (value) => !isEmpty(value),
};

/** The ids of the rows this view shows, in its order. A sort or filter on a column that has gone is passed over. */
export function viewRows(snapshot: SheetSnapshot, view: SheetView): string[] {
    const known = new Set(snapshot.columns.map(({ id }) => id));
    const filters = view.filters.filter(({ colId }) => known.has(colId));
    const sorts = view.sort.filter(({ colId }) => known.has(colId));
    const query = view.query.trim();

    const rows = snapshot.rowIds.filter(
        (rowId) =>
            filters.every(({ colId, op, value }) => FILTERS[op](evaluate(snapshot, rowId, colId), value ?? '')) &&
            (query === '' || snapshot.columns.some(({ id }) => contains(evaluate(snapshot, rowId, id), query))),
    );
    if (sorts.length === 0) return rows;

    // Each value is looked up once, not once per comparison. Rows that tie keep the shared order.
    const keyed = rows.map((rowId) => ({ rowId, values: sorts.map(({ colId }) => evaluate(snapshot, rowId, colId)) }));
    keyed.sort((a, b) => {
        for (let i = 0; i < sorts.length; i++) {
            const order = sortValues(a.values[i]!, b.values[i]!, sorts[i]!.dir);
            if (order !== 0) return order;
        }
        return 0;
    });
    return keyed.map(({ rowId }) => rowId);
}
