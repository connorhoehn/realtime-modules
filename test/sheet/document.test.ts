import * as Y from 'yjs';
import { MAX_SHEET_COLUMNS, MAX_SHEET_ROWS, evaluate, openSheet, seedSheet, type SheetChange, type SheetOp } from '../../src/sheet';
import { TEAM, colId, makePeer, set, table } from './helpers';

const names = (peer: ReturnType<typeof makePeer>) => table(peer.sheet.snapshot()).rows.map(([name]) => name);

describe('openSheet', () => {
    it('writes nothing by being opened', () => {
        const { ydoc, sheet } = makePeer('ana');
        expect(Y.encodeStateAsUpdate(ydoc)).toHaveLength(2);
        expect(sheet.snapshot()).toMatchObject({ columns: [], rowIds: [] });
    });

    it('keeps two sheets in one document apart', () => {
        const ydoc = new Y.Doc();
        seedSheet(ydoc, TEAM, 'sheet:a');
        const a = openSheet(ydoc, 'sheet:a');
        const b = openSheet(ydoc, 'sheet:b');
        expect(a.snapshot().rowIds).toHaveLength(4);
        expect(b.snapshot().rowIds).toHaveLength(0);
    });

    it('gives the same snapshot until something changes, and leaves an old one as it was', () => {
        const peer = makePeer('ana', TEAM);
        const before = peer.sheet.snapshot();
        expect(peer.sheet.snapshot()).toBe(before);
        const headcount = colId(before, 'Headcount');
        set(peer, 'r1', 'Headcount', 9);
        const after = peer.sheet.snapshot();
        expect(after).not.toBe(before);
        expect(before.cell('r1', headcount)?.v).toBe(3);
        expect(evaluate(before, 'r1', headcount)).toBe(3);
        expect(after.cell('r1', headcount)).toEqual({ v: 9, by: 'ana', at: expect.any(Number) });
        // What did not change keeps its identity, so a grid can skip it.
        expect(after.columns).toBe(before.columns);
        expect(after.rowIds).toBe(before.rowIds);
        expect(after.cell('r2', headcount)).toBe(before.cell('r2', headcount));
    });

    it('tells observers once per change, with the cells and whose change it was', () => {
        const peer = makePeer('ana', TEAM);
        const changes: SheetChange[] = [];
        const stop = peer.sheet.observe((change) => changes.push(change));
        const [name, headcount] = peer.sheet.snapshot().columns.map(({ id }) => id) as [string, string];
        peer.sheet.apply([
            { op: 'set', cells: [{ rowId: 'r1', colId: name, value: 'Anna' }, { rowId: 'r2', colId: headcount, value: null }] },
            { op: 'insert-rows', count: 1 },
        ], 'ana');
        expect(changes).toHaveLength(1);
        expect(changes[0]).toMatchObject({ local: true, cells: [{ rowId: 'r1', colId: name }, { rowId: 'r2', colId: headcount }] });
        openSheet(peer.ydoc).apply([{ op: 'delete-rows', rowIds: ['r1'] }], 'ben');
        expect(changes[1]!.local).toBe(false);
        // The three cells of the deleted row, once each.
        expect(changes[1]!.cells.map(({ rowId, colId: id }) => `${rowId} ${id}`).sort()).toEqual(['r1 c1', 'r1 c2', 'r1 c3']);
        stop();
        set(peer, 'r3', 'Name', 'x');
        expect(changes).toHaveLength(2);
    });
});

describe('ops', () => {
    it('insert rows before a row and at the end, and say which', () => {
        const peer = makePeer('ana', TEAM);
        const { inserted } = peer.sheet.apply([{ op: 'insert-rows', before: 'r2', count: 2 }, { op: 'insert-rows', count: 1 }, { op: 'insert-rows', count: 1 }], 'ana');
        expect(inserted).toHaveLength(4);
        expect(peer.sheet.snapshot().rowIds).toEqual(['r1', inserted[0], inserted[1], 'r2', 'r3', 'r4', inserted[2], inserted[3]]);
    });

    it('insert, change and delete columns', () => {
        const peer = makePeer('ana', TEAM);
        const status = colId(peer.sheet.snapshot(), 'Status');
        const { inserted: [team] } = peer.sheet.apply([{ op: 'insert-column', before: status, column: { title: ' Team ', type: 'choice', choices: ['a', 'b'], width: 90 } }], 'ana');
        expect(table(peer.sheet.snapshot()).titles).toEqual(['Name', 'Headcount', 'Team', 'Status']);
        peer.sheet.apply([{ op: 'update-column', colId: team!, patch: { id: 'nope', width: undefined, type: 'text', readOnly: true } }], 'ana');
        expect(peer.sheet.snapshot().columns[2]).toEqual({ id: team, title: 'Team', type: 'text', choices: ['a', 'b'], readOnly: true });
        peer.sheet.apply([{ op: 'delete-column', colId: status }], 'ana');
        expect(table(peer.sheet.snapshot()).titles).toEqual(['Name', 'Headcount', 'Team']);
        expect(peer.sheet.snapshot().cell('r1', status)).toBeUndefined();
    });

    it('sort for everyone, and leave a row that is not listed in place', () => {
        const peer = makePeer('ana', TEAM);
        peer.sheet.apply([{ op: 'apply-order', rowIds: ['r4', 'r3', 'r1'] }], 'ana');
        expect(peer.sheet.snapshot().rowIds).toEqual(['r4', 'r2', 'r3', 'r1']);
    });

    it('read a cell through its column type, and give back what was typed when the type changes', () => {
        const peer = makePeer('ana', TEAM);
        const status = colId(peer.sheet.snapshot(), 'Status');
        const as = (type: 'text' | 'number' | 'date' | 'check', value: string) => {
            peer.sheet.apply([{ op: 'update-column', colId: status, patch: { type } }, { op: 'set', cells: [{ rowId: 'r1', colId: status, value }] }], 'ana');
            return peer.sheet.snapshot().cell('r1', status)?.v;
        };
        expect(as('number', '1,200')).toBe(1200);
        expect(as('check', 'yes')).toBe(true);
        expect(as('date', '2026-3-4')).toBe('2026-03-04');
        expect(as('date', 'soon')).toBe('soon');
        expect(as('number', '007')).toBe(7);
        peer.sheet.apply([{ op: 'update-column', colId: status, patch: { type: 'text' } }], 'ana');
        expect(peer.sheet.snapshot().cell('r1', status)?.v).toBe('007');
    });

    it('empty a cell with null or an empty string', () => {
        const peer = makePeer('ana', TEAM);
        set(peer, 'r1', 'Name', null);
        set(peer, 'r2', 'Name', '');
        expect(names(peer)).toEqual([null, null, 'Chen', 'Dee']);
        expect(peer.sheet.snapshot().cell('r1', 'c1')).toBeUndefined();
    });

    it('refuse what cannot be done, with the reason once, and do the rest', () => {
        const peer = makePeer('ana', { columns: [...TEAM.columns, { title: 'Id', type: 'text', readOnly: true }], rows: TEAM.rows });
        const [name, , , id] = peer.sheet.snapshot().columns.map((column) => column.id) as string[];
        const ops = [
            { op: 'set', cells: [{ rowId: 'r1', colId: id, value: 1 }, { rowId: 'r2', colId: id, value: 2 }, { rowId: 'r9', colId: name, value: 3 }, { rowId: 'r1', colId: name, value: 'Al' }] },
            { op: 'insert-rows', before: 'r9', count: 1 },
            { op: 'insert-rows', count: MAX_SHEET_ROWS },
            { op: 'insert-column', column: { title: ' ', type: 'text' } },
            { op: 'update-column', colId: name, patch: { type: 'money' } },
            { op: 'shuffle' },
        ] as SheetOp[];
        expect(peer.sheet.apply(ops, 'ana')).toEqual({
            inserted: [],
            refused: [
                { op: 0, message: '"Id" is read-only.' },
                { op: 0, message: 'That row is no longer in the sheet.' },
                { op: 1, message: 'The row to add before is no longer in the sheet.' },
                { op: 2, message: 'A sheet holds at most 5,000 rows.' },
                { op: 3, message: 'A column needs a title.' },
                { op: 4, message: '"money" is not a kind of column. Use text, number, date, choice, check.' },
                { op: 5, message: 'A sheet has no change called "shuffle".' },
            ],
        });
        expect(names(peer)).toEqual(['Al', 'Ben', 'Chen', 'Dee']);
        const columns = Array.from({ length: MAX_SHEET_COLUMNS }, (_, i): SheetOp => ({ op: 'insert-column', column: { title: `C${i}`, type: 'text' } }));
        expect(peer.sheet.apply(columns, 'ana').refused).toHaveLength(4);
    });
});

describe('seedSheet', () => {
    it('leaves a sheet that has something in it alone', () => {
        const peer = makePeer('ana', TEAM);
        expect(seedSheet(peer.ydoc, { columns: [{ title: 'Other', type: 'text' }], rows: [] })).toBe(false);
        expect(table(peer.sheet.snapshot()).titles).toEqual(['Name', 'Headcount', 'Status']);
    });

    it('works out formulas that name its columns, and names a column without a title', () => {
        const { sheet } = makePeer('ana', { columns: [{ title: 'N', type: 'number' }, { title: '', type: 'text' }], rows: [[2, null], [3], ['=SUM(N)', '=[N] * 2']] });
        expect(table(sheet.snapshot())).toEqual({ titles: ['N', 'Column 2'], rows: [[2, null], [3, null], [5, 10]] });
    });
});
