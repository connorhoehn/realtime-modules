"use strict";
// realtime-modules/src/sheet/functions.ts
//
// The functions a formula can call, one entry each. A new one is a new entry:
// the reader checks its arguments from `takes`, and nothing else lists them.
Object.defineProperty(exports, "__esModule", { value: true });
exports.findFunction = exports.ColumnEntries = void 0;
const values_1 = require("./values");
function summarise(values) {
    const summary = { numbers: 0, sum: 0, least: Infinity, most: -Infinity, dates: 0, first: '', last: '' };
    for (const value of values) {
        if (value === null || typeof value === 'boolean')
            continue;
        if ((0, values_1.isSheetError)(value)) {
            summary.problem ??= value;
            continue;
        }
        const number = typeof value === 'number' ? value : (0, values_1.parseNumber)(value);
        if (number !== undefined) {
            summary.numbers++;
            summary.sum += number;
            if (number < summary.least)
                summary.least = number;
            if (number > summary.most)
                summary.most = number;
            continue;
        }
        const date = (0, values_1.parseDate)(value);
        if (date === undefined)
            continue;
        if (summary.dates === 0 || date < summary.first)
            summary.first = date;
        if (summary.dates === 0 || date > summary.last)
            summary.last = date;
        summary.dates++;
    }
    return summary;
}
/** Everything in one column that a column name reads, worked out once and shared by every formula that names it. */
class ColumnEntries {
    title;
    values;
    summary;
    counts = new Map();
    constructor(title, values) {
        this.title = title;
        this.values = values;
    }
    summarise() {
        if (!this.summary) {
            this.summary = summarise(this.values);
            // Not the cell's own message: which error comes first would depend on the order of the rows.
            if (this.summary.problem)
                this.summary.problem = { error: 'value', message: `A cell in ${this.title} has an error.` };
        }
        return this.summary;
    }
    /** An empty cell counts only when empty is what was asked for. */
    count(op, wanted) {
        const key = `${op} ${typeof wanted} ${wanted}`;
        let count = this.counts.get(key);
        if (count === undefined) {
            const wantsEmpty = op === '=' && (wanted === null || wanted === '');
            count = this.values.filter((value) => value === null ? wantsEmpty : !(0, values_1.isSheetError)(value) && (0, values_1.compareValues)(op, value, wanted) === true).length;
            this.counts.set(key, count);
        }
        return count;
    }
}
exports.ColumnEntries = ColumnEntries;
function overNumbers(name, finish) {
    return {
        usage: `${name}(Column)`,
        takes: ['either'],
        repeats: true,
        run(args) {
            const all = args.map((arg) => arg.column?.summarise() ?? summarise([arg.value()]));
            const problem = all.find((part) => part.problem)?.problem;
            if (problem)
                return problem;
            const dated = all.filter((part) => part.dates > 0);
            return finish({
                numbers: all.reduce((n, part) => n + part.numbers, 0),
                sum: all.reduce((n, part) => n + part.sum, 0),
                least: Math.min(...all.map((part) => part.least)),
                most: Math.max(...all.map((part) => part.most)),
                dates: dated.reduce((n, part) => n + part.dates, 0),
                first: dated.map((part) => part.first).sort()[0] ?? '',
                last: dated.map((part) => part.last).sort().at(-1) ?? '',
            });
        },
    };
}
const WRITTEN_CONDITION = /^(<>|<=|>=|=|<|>)\s*(.*)$/s;
const FUNCTIONS = {
    SUM: overNumbers('SUM', (s) => s.sum),
    AVERAGE: overNumbers('AVERAGE', (s) => (s.numbers > 0 ? s.sum / s.numbers : { error: 'divide', message: 'There are no numbers to average.' })),
    COUNT: overNumbers('COUNT', (s) => s.numbers + s.dates),
    // Of dates when there are no numbers, so MIN(Start) is the earliest start.
    MIN: overNumbers('MIN', (s) => (s.numbers > 0 ? s.least : s.dates > 0 ? s.first : null)),
    MAX: overNumbers('MAX', (s) => (s.numbers > 0 ? s.most : s.dates > 0 ? s.last : null)),
    COUNTIF: {
        usage: 'COUNTIF(Status, "done") or COUNTIF(Headcount, > 5)',
        takes: ['column', 'condition'],
        run([entries, condition]) {
            const wanted = condition.value();
            if ((0, values_1.isSheetError)(wanted))
                return wanted;
            // ">5" as text, the way other spreadsheets write it.
            const written = condition.op === undefined && typeof wanted === 'string' ? WRITTEN_CONDITION.exec(wanted) : null;
            return written
                ? entries.column.count(written[1], written[2])
                : entries.column.count(condition.op ?? '=', wanted);
        },
    },
    IF: {
        usage: 'IF([Headcount] > 5, "large", "small")',
        takes: ['value', 'value', 'value'],
        optional: 1,
        run([test, then, otherwise]) {
            const answer = test.value();
            if ((0, values_1.isSheetError)(answer))
                return answer;
            if (typeof answer === 'string')
                return { error: 'value', message: `IF needs something true or false, and "${answer.slice(0, 40)}" is text.` };
            return answer ? then.value() : otherwise?.value() ?? null;
        },
    },
};
const findFunction = (name) => (Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined);
exports.findFunction = findFunction;
//# sourceMappingURL=functions.js.map