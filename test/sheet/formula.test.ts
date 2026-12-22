import { evaluate, isSheetError, type SheetSeed, type SheetValue } from '../../src/sheet';
import { colId, makePeer, set } from './helpers';

const SEED: SheetSeed = {
    columns: [
        { title: 'Name', type: 'text' },
        { title: 'Headcount', type: 'number' },
        { title: 'Cost (USD)', type: 'number' },
        { title: 'Status', type: 'choice', choices: ['done', 'open'] },
        { title: 'Start date', type: 'date' },
        { title: 'Max', type: 'number' },
        { title: 'Out', type: 'text' },
    ],
    rows: [
        ['Ana', 3, 100, 'done', '2026-03-01', 1],
        ['Ben', 7, 250.5, 'open', '2026-01-15', 2],
        ['Chen', null, 40, 'Done', '2026-02-01', 3],
        ['Dee', 'TBD', 9.5, null, null, 4],
    ],
};

/** The formula worked out in Ana's row, in an empty column. */
function run(formula: string, rowId = 'r1') {
    const peer = makePeer('ana', SEED);
    set(peer, rowId, 'Out', formula);
    const snapshot = peer.sheet.snapshot();
    return evaluate(snapshot, rowId, colId(snapshot, 'Out'));
}
const message = (formula: string): string => {
    const value = run(formula);
    return isSheetError(value) ? `${value.error}: ${value.message}` : `no error: ${value}`;
};

describe('arithmetic', () => {
    it.each<[string, SheetValue]>([
        ['=1 + 2 * 3', 7],
        ['=(1 + 2) * 3', 9],
        ['=10 - 4 - 3', 3],
        ['=100 / 10 / 5', 2],
        ['=-3 + 5', 2],
        ['=2 * -3', -6],
        ['=--4', 4],
        ['=0.1 + 0.2', 0.3],
        ['=1.5e3', 1500],
        ['=[Headcount] * 2', 6],
        ['=[headcount]+[Cost (USD)]', 103],
        ['="Ana"', 'Ana'],
        ['="say ""hi"""', 'say "hi"'],
    ])('%s is %s', (formula, value) => expect(run(formula)).toBe(value));

    it('reads an empty cell as nothing: 0 in a sum', () => {
        expect(run('=[Headcount] + 1', 'r3')).toBe(1);
        expect(run('=[Headcount]', 'r3')).toBeNull();
    });
});

describe('functions', () => {
    it.each<[string, SheetValue]>([
        ['=SUM(Headcount)', 10],
        ['=sum( headcount )', 10],
        ['=SUM(Cost (USD))', 400],
        ["=SUM('Cost (USD)')", 400],
        ['=SUM(Headcount, Cost (USD), 5, 1 + 1)', 417],
        ['=AVERAGE(Headcount)', 5],
        ['=COUNT(Headcount)', 2],
        ['=COUNT(Start date)', 3],
        ['=MIN(Headcount)', 3],
        ['=MAX(Headcount)', 7],
        ['=MAX(Max)', 4],
        ['=MIN(Start date)', '2026-01-15'],
        ['=MAX(Start date)', '2026-03-01'],
        ['=MAX(Name)', null],
        ['=SUM(Headcount) / COUNT(Headcount)', 5],
        ['=COUNTIF(Status, "done")', 2],
        ['=COUNTIF(Headcount, ">5")', 1],
        ['=COUNTIF(Headcount, > 2 + 1)', 1],
        ['=COUNTIF(Headcount, >= [Headcount])', 2],
        ['=COUNTIF(Status, <> "done")', 1],
        ['=COUNTIF(Status, "")', 1],
        ['=COUNTIF(Status, <> "")', 3],
        ['=COUNTIF(Start date, > "2026-01-31")', 2],
        ['=IF([Headcount] > 2, "large", "small")', 'large'],
        ['=IF([Headcount] <= 2, "small", IF([Status] = "DONE", "done", "?"))', 'done'],
        ['=IF([Headcount] = 4, 1)', null],
        ['=[Headcount] <> 3', false],
        ['=IF(TRUE, 1, 2)', 1],
    ])('%s is %s', (formula, value) => expect(run(formula)).toBe(value));
});

describe('what cannot be worked out is a value with a plain sentence', () => {
    it.each([
        ['=1 / 0', 'divide: This divides by zero.'],
        ['=SUM(Budget)', 'name: There is no column called "Budget".'],
        ['=SUM(Head count)', 'name: There is no column called "Head count".'],
        ['=[Budget] + 1', 'name: There is no column called "Budget".'],
        ['=TOTAL(Headcount)', 'name: There is no function called TOTAL.'],
        ['=[Name] * 2', 'value: "Ana" is not a number.'],
        ['=[Name] < 2', 'value: "Ana" and "2" cannot be compared.'],
        ['=Headcount * 2', "value: Headcount is a whole column here. Write [Headcount] for this row's cell."],
        ['=IF([Name], 1, 2)', 'value: IF needs something true or false, and "Ana" is text.'],
        ['=AVERAGE(Name)', 'divide: There are no numbers to average.'],
        ['=COUNTIF([Status], "done")', 'syntax: The first thing in the brackets has to be a column: COUNTIF(Status, "done") or COUNTIF(Headcount, > 5).'],
        ['=COUNTIF(Status)', 'syntax: COUNTIF is written COUNTIF(Status, "done") or COUNTIF(Headcount, > 5).'],
        ['=IF(1, 2, 3, 4)', 'syntax: IF is written IF([Headcount] > 5, "large", "small").'],
        ['=(1 + 2', 'syntax: The formula stops too early: ")" is missing.'],
        ['=1 +', 'syntax: The formula stops too early.'],
        ['=1 2', 'syntax: "2" is not expected there.'],
        ['= ', 'syntax: The formula is empty.'],
        ['=SUM(Headcount', 'syntax: The formula stops too early: ")" is missing.'],
        ['=SUM(1 "a")', 'syntax: The formula needs ")" before ""a"".'],
        ['=SUM()', 'syntax: SUM is written SUM(Column).'],
        ['="open', 'syntax: A piece of text is missing its closing quote.'],
        ['=[Headcount', 'syntax: A column name is missing its closing bracket.'],
        ['=2 ^ 3', 'syntax: The formula has a "^" that cannot be read.'],
        ['=1e308 * 10', 'value: The result is too large.'],
        [`=${'('.repeat(300)}1${')'.repeat(300)}`, 'syntax: The formula has too many brackets inside each other.'],
        [`=1${'+1'.repeat(600)}`, 'syntax: A formula can be at most 1,000 characters.'],
        ['=constructor(1)', 'name: There is no function called CONSTRUCTOR.'],
    ])('%s', (formula, expected) => expect(message(formula)).toBe(expected));
});

describe('a total and its column', () => {
    it('leaves totals of a column out of that column, wherever they stand', () => {
        const peer = makePeer('ana', SEED);
        const { inserted } = peer.sheet.apply([{ op: 'insert-rows', count: 2 }], 'ana');
        set(peer, inserted[0]!, 'Headcount', '=SUM(Headcount)');
        set(peer, inserted[1]!, 'Headcount', '=AVERAGE(Headcount)');
        set(peer, 'r1', 'Out', '=[Headcount] / SUM(Headcount)');
        const snapshot = peer.sheet.snapshot();
        const headcount = colId(snapshot, 'Headcount');
        expect(evaluate(snapshot, inserted[0]!, headcount)).toBe(10);
        expect(evaluate(snapshot, inserted[1]!, headcount)).toBe(5);
        expect(evaluate(snapshot, 'r1', colId(snapshot, 'Out'))).toBe(0.3);
    });

    it('does add up a column of shares, whose formulas total another column', () => {
        const peer = makePeer('ana', SEED);
        for (const rowId of ['r1', 'r2']) set(peer, rowId, 'Out', '=[Headcount] / SUM(Headcount)');
        set(peer, 'r1', 'Status', '=SUM(Out)');
        const snapshot = peer.sheet.snapshot();
        expect(evaluate(snapshot, 'r1', colId(snapshot, 'Status'))).toBe(1);
    });
});

describe('cycles', () => {
    const valuesOf = (formulas: Record<string, string>, askFirst: string) => {
        const peer = makePeer('ana', SEED);
        for (const [title, formula] of Object.entries(formulas)) set(peer, 'r1', title, formula);
        const snapshot = peer.sheet.snapshot();
        evaluate(snapshot, 'r1', colId(snapshot, askFirst));
        return Object.fromEntries(Object.keys(formulas).map((title) => {
            const value = evaluate(snapshot, 'r1', colId(snapshot, title));
            return [title, isSheetError(value) ? value.error : value];
        }));
    };

    it('finds a cell that reads itself', () => {
        expect(valuesOf({ Headcount: '=[Headcount] + 1' }, 'Headcount')).toEqual({ Headcount: 'cycle' });
    });

    it('finds the same cycle whichever cell is asked first', () => {
        // Name, Headcount and Max go round; Out only reads one of them.
        const formulas = { Headcount: '=[Name]', Name: '=[Headcount] + [Max]', Max: '=[Name]', Out: '=[Max]' };
        const expected = { Headcount: 'cycle', Name: 'cycle', Max: 'cycle', Out: 'value' };
        for (const first of Object.keys(formulas)) expect(valuesOf(formulas, first)).toEqual(expected);
    });

    it('finds a cycle that passes through a whole column', () => {
        expect(valuesOf({ Headcount: '=[Out]', Out: '=SUM(Headcount)' }, 'Out')).toEqual({ Headcount: 'cycle', Out: 'cycle' });
    });

    it('does not depend on which way an IF went', () => {
        expect(valuesOf({ Headcount: '=IF(TRUE, 1, [Max])', Max: '=[Headcount]' }, 'Headcount')).toEqual({ Headcount: 'cycle', Max: 'cycle' });
    });

    it('is gone as soon as one cell of it changes', () => {
        const peer = makePeer('ana', SEED);
        set(peer, 'r1', 'Headcount', '=[Max]');
        set(peer, 'r1', 'Max', '=[Headcount]');
        const max = colId(peer.sheet.snapshot(), 'Max');
        expect(evaluate(peer.sheet.snapshot(), 'r1', max)).toMatchObject({ error: 'cycle' });
        set(peer, 'r1', 'Headcount', 12);
        expect(evaluate(peer.sheet.snapshot(), 'r1', max)).toBe(12);
    });
});

describe('column names', () => {
    const outOf = (peer: ReturnType<typeof makePeer>) => {
        const snapshot = peer.sheet.snapshot();
        const out = colId(snapshot, 'Out');
        return { f: snapshot.cell('r1', out)?.f, value: evaluate(snapshot, 'r1', out) };
    };
    const rename = (peer: ReturnType<typeof makePeer>, from: string, title: string) =>
        peer.sheet.apply([{ op: 'update-column', colId: colId(peer.sheet.snapshot(), from), patch: { title } }], 'ben');

    it('follow a rename, in both ways of naming a column, and show the new title', () => {
        const peer = makePeer('ana', SEED);
        set(peer, 'r1', 'Out', '=SUM(Headcount) + [Headcount]');
        rename(peer, 'Headcount', 'People [now]');
        expect(outOf(peer)).toEqual({ f: "=SUM('People [now]') + [People [now]]]", value: 13 });
        rename(peer, 'People [now]', 'Staff');
        expect(outOf(peer)).toEqual({ f: '=SUM(Staff) + [Staff]', value: 13 });
    });

    it('survive a rename even when the formula was written before the column was there', () => {
        const peer = makePeer('ana', SEED);
        set(peer, 'r1', 'Out', '=SUM(Budget)');
        const [budget] = peer.sheet.apply([{ op: 'insert-column', column: { title: 'Budget', type: 'number' } }], 'ana').inserted;
        peer.sheet.apply([{ op: 'set', cells: [{ rowId: 'r1', colId: budget!, value: 9 }] }], 'ana');
        expect(outOf(peer)).toEqual({ f: '=SUM(Budget)', value: 9 });
        rename(peer, 'Budget', 'Money');
        expect(outOf(peer)).toEqual({ f: '=SUM(Money)', value: 9 });
    });

    it('say so when the column is deleted, under the title it had', () => {
        const peer = makePeer('ana', SEED);
        set(peer, 'r1', 'Out', '=SUM(Headcount)');
        peer.sheet.apply([{ op: 'delete-column', colId: colId(peer.sheet.snapshot(), 'Headcount') }], 'ana');
        expect(outOf(peer)).toEqual({ f: '=SUM(Headcount)', value: { error: 'name', message: 'There is no column called "Headcount".' } });
        peer.sheet.undoManager.undo();
        expect(outOf(peer).value).toBe(10);
    });

    it('are quoted when another title could swallow them', () => {
        const peer = makePeer('ana', SEED);
        peer.sheet.apply([
            { op: 'insert-column', column: { title: 'Max - Headcount', type: 'number' } },
            { op: 'set', cells: [{ rowId: 'r1', colId: colId(peer.sheet.snapshot(), 'Out'), value: "=SUM('Max') - SUM(Headcount)" }] },
        ], 'ana');
        expect(outOf(peer)).toEqual({ f: "=SUM('Max') - SUM(Headcount)", value: 0 });
    });
});
