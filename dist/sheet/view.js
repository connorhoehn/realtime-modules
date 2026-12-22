"use strict";
// realtime-modules/src/sheet/view.ts
//
// One person's own sort, filter and search. It picks and orders row ids and
// writes nothing: sorting never moves a row under somebody else's cursor.
// "Apply for everyone" is the `apply-order` op.
Object.defineProperty(exports, "__esModule", { value: true });
exports.EMPTY_VIEW = void 0;
exports.viewRows = viewRows;
const calc_1 = require("./calc");
const values_1 = require("./values");
exports.EMPTY_VIEW = { sort: [], filters: [], query: '' };
const textOf = (value) => ((0, values_1.isSheetError)(value) ? '' : (0, values_1.valueText)(value));
const contains = (value, text) => textOf(value).toLowerCase().includes(text.trim().toLowerCase());
const isEmpty = (value) => value === null || value === '';
const listed = (wanted) => (Array.isArray(wanted) ? wanted : [wanted]);
/** An empty cell is only itself: it is not less than 5, and it is "not done". */
const compares = (op, whenEmpty) => (value, wanted) => listed(wanted).some((one) => (isEmpty(value) ? whenEmpty(one) : !(0, values_1.isSheetError)(value) && (0, values_1.compareValues)(op, value, one) === true));
const is = compares('=', (wanted) => wanted === '');
const FILTERS = {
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
function viewRows(snapshot, view) {
    const known = new Set(snapshot.columns.map(({ id }) => id));
    const filters = view.filters.filter(({ colId }) => known.has(colId));
    const sorts = view.sort.filter(({ colId }) => known.has(colId));
    const query = view.query.trim();
    const rows = snapshot.rowIds.filter((rowId) => filters.every(({ colId, op, value }) => FILTERS[op]((0, calc_1.evaluate)(snapshot, rowId, colId), value ?? '')) &&
        (query === '' || snapshot.columns.some(({ id }) => contains((0, calc_1.evaluate)(snapshot, rowId, id), query))));
    if (sorts.length === 0)
        return rows;
    // Each value is looked up once, not once per comparison. Rows that tie keep the shared order.
    const keyed = rows.map((rowId) => ({ rowId, values: sorts.map(({ colId }) => (0, calc_1.evaluate)(snapshot, rowId, colId)) }));
    keyed.sort((a, b) => {
        for (let i = 0; i < sorts.length; i++) {
            const order = (0, values_1.sortValues)(a.values[i], b.values[i], sorts[i].dir);
            if (order !== 0)
                return order;
        }
        return 0;
    });
    return keyed.map(({ rowId }) => rowId);
}
//# sourceMappingURL=view.js.map