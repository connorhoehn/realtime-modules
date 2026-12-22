import { EMPTY_VIEW, viewRows, type SheetFilter, type SheetSeed, type SheetSort, type SheetView } from '../../src/sheet';
import { colId, makePeer, set } from './helpers';

const SEED: SheetSeed = {
    columns: [{ title: 'Name', type: 'text' }, { title: 'Age', type: 'number' }, { title: 'Start', type: 'date' }, { title: 'Ok', type: 'check' }],
    rows: [
        ['item 10', 30, '2026-02-01', true],
        ['item 9', 4, '2025-12-31', false],
        ['Émile', null, null, null],
        ['zoe', 'TBD', '2026-02-01', true],
        ['Ana', 30, '2026-03-01', false],
    ],
};

describe('viewRows', () => {
    const peer = makePeer('ana', SEED);
    const snapshot = peer.sheet.snapshot();
    const show = (view: Partial<SheetView>) => viewRows(snapshot, { ...EMPTY_VIEW, ...view }).join(' ');
    const sort = (...by: [string, SheetSort['dir']][]) => show({ sort: by.map(([title, dir]) => ({ colId: colId(snapshot, title), dir })) });
    const filter = (title: string, op: SheetFilter['op'], value?: SheetFilter['value']) => show({ filters: [{ colId: colId(snapshot, title), op, value }] });

    it('is the shared order when nothing is asked for', () => expect(show({})).toBe('r1 r2 r3 r4 r5'));

    it('sorts text as people read it, with numbers in it counted', () => {
        expect(sort(['Name', 'asc'])).toBe('r5 r3 r2 r1 r4');
        expect(sort(['Name', 'desc'])).toBe('r4 r1 r2 r3 r5');
    });

    it('keeps empty cells last in both directions and ties in the shared order', () => {
        expect(sort(['Age', 'asc'])).toBe('r2 r1 r5 r4 r3');
        expect(sort(['Age', 'desc'])).toBe('r4 r1 r5 r2 r3');
        expect(sort(['Age', 'asc'], ['Start', 'desc'])).toBe('r2 r5 r1 r4 r3');
    });

    it('filters', () => {
        expect(filter('Age', 'is', 30)).toBe('r1 r5');
        expect(filter('Age', 'is', '30')).toBe('r1 r5');
        expect(filter('Age', 'is-not', 30)).toBe('r2 r3 r4');
        expect(filter('Age', 'gt', '5')).toBe('r1 r5');
        expect(filter('Age', 'lt', 5)).toBe('r2');
        expect(filter('Start', 'gt', '2026-01-31')).toBe('r1 r4 r5');
        expect(filter('Name', 'contains', 'ITEM')).toBe('r1 r2');
        expect(filter('Name', 'one-of', ['ana', 'zoe'])).toBe('r4 r5');
        expect(filter('Age', 'empty')).toBe('r3');
        expect(filter('Age', 'not-empty')).toBe('r1 r2 r4 r5');
        expect(filter('Ok', 'is', 'TRUE')).toBe('r1 r4');
    });

    it('finds text in any column', () => {
        expect(show({ query: ' 2026-02 ' })).toBe('r1 r4');
        expect(show({ query: 'nothing like it' })).toBe('');
    });

    it('passes over a column that has been deleted', () => {
        const gone = { sort: [{ colId: 'gone', dir: 'asc' as const }], filters: [{ colId: 'gone', op: 'empty' as const }], query: '' };
        expect(viewRows(snapshot, gone)).toEqual(snapshot.rowIds);
    });

    it('sorts and filters formulas by their results, with errors after everything else', () => {
        const other = makePeer('ben', SEED);
        for (const [row, formula] of [['r1', '=100'], ['r2', '=1/0'], ['r3', '=[Age] + 7']] as const) set(other, row, 'Age', formula);
        const now = other.sheet.snapshot();
        const age = colId(now, 'Age');
        // r3 now reads itself, so it is an error as well.
        expect(viewRows(now, { ...EMPTY_VIEW, sort: [{ colId: age, dir: 'desc' }] })).toEqual(['r4', 'r1', 'r5', 'r2', 'r3']);
        expect(viewRows(now, { ...EMPTY_VIEW, filters: [{ colId: age, op: 'gt', value: 50 }] })).toEqual(['r1']);
    });

    it('writes nothing to the document', () => {
        const updates: unknown[] = [];
        peer.ydoc.on('update', (update) => updates.push(update));
        sort(['Name', 'asc']);
        expect(updates).toEqual([]);
        expect(peer.sheet.snapshot()).toBe(snapshot);
    });
});
