import { TEAM, colId, makePeer, set, syncAll, table, type Peer } from './helpers';

const rowsOf = (peer: Peer) => table(peer.sheet.snapshot()).rows;
const undo = (peer: Peer) => peer.sheet.undoManager.undo();
const redo = (peer: Peer) => peer.sheet.undoManager.redo();

/** Two people on one sheet who see each other's changes at once. */
function pair(): { ana: Peer; ben: Peer; sync: () => void } {
    const ana = makePeer('ana', TEAM);
    const ben = makePeer('ben');
    const sync = () => syncAll(ana, ben);
    sync();
    return { ana, ben, sync };
}

describe('undo', () => {
    it('takes back one change at a time, and redo puts it back', () => {
        const { ana } = pair();
        set(ana, 'r1', 'Headcount', 10);
        set(ana, 'r1', 'Headcount', 20);
        undo(ana);
        expect(rowsOf(ana)[0]![1]).toBe(10);
        undo(ana);
        expect(rowsOf(ana)[0]![1]).toBe(3);
        redo(ana);
        redo(ana);
        expect(rowsOf(ana)[0]![1]).toBe(20);
    });

    it('does not empty a seeded sheet', () => {
        const { ana } = pair();
        undo(ana);
        expect(rowsOf(ana)).toHaveLength(4);
    });

    it('takes back only your own change', () => {
        const { ana, ben, sync } = pair();
        set(ana, 'r1', 'Headcount', 10);
        sync();
        set(ben, 'r2', 'Headcount', 20);
        sync();
        undo(ana);
        sync();
        for (const peer of [ana, ben]) expect(rowsOf(peer).map((row) => row[1])).toEqual([3, 20, 2, 5]);
        undo(ben);
        sync();
        expect(rowsOf(ana).map((row) => row[1])).toEqual([3, 1, 2, 5]);
    });

    it('leaves a cell alone that somebody else has written since', () => {
        const { ana, ben, sync } = pair();
        set(ana, 'r1', 'Headcount', 10);
        sync();
        set(ben, 'r1', 'Headcount', 20);
        sync();
        undo(ana);
        sync();
        for (const peer of [ana, ben]) expect(rowsOf(peer)[0]![1]).toBe(20);
    });

    it('brings back deleted rows, in place, with their values', () => {
        const { ana, ben, sync } = pair();
        ana.sheet.apply([{ op: 'delete-rows', rowIds: ['r2', 'r3'] }], 'ana');
        sync();
        expect(rowsOf(ben)).toHaveLength(2);
        undo(ana);
        sync();
        for (const peer of [ana, ben]) expect(rowsOf(peer)).toEqual(TEAM.rows);
    });

    it('takes back a sort for everyone, keeping a row somebody added since', () => {
        const { ana, ben, sync } = pair();
        ana.sheet.apply([{ op: 'apply-order', rowIds: ['r4', 'r3', 'r2', 'r1'] }], 'ana');
        sync();
        const [added] = ben.sheet.apply([{ op: 'insert-rows', count: 1 }], 'ben').inserted;
        sync();
        undo(ana);
        sync();
        expect(ben.sheet.snapshot().rowIds).toEqual(['r1', 'r2', 'r3', 'r4', added]);
    });

    it('does not take away a row or column you added once somebody has written in it', () => {
        const { ana, ben, sync } = pair();
        const { inserted: [kept, unused] } = ana.sheet.apply([{ op: 'insert-rows', count: 2 }], 'ana');
        const { inserted: [column] } = ana.sheet.apply([{ op: 'insert-column', column: { title: 'Note', type: 'text' } }], 'ana');
        sync();
        ben.sheet.apply([{ op: 'set', cells: [{ rowId: kept!, colId: column!, value: 'hi' }] }], 'ben');
        sync();
        undo(ana);
        undo(ana);
        sync();
        const snapshot = ben.sheet.snapshot();
        expect(snapshot.cell(kept!, column!)?.v).toBe('hi');
        expect(snapshot.rowIds).not.toContain(unused);
        expect(colId(snapshot, 'Note')).toBe(column);
    });

    it('takes back a column change even when others have written in the column', () => {
        const { ana, ben, sync } = pair();
        set(ben, 'r1', 'Headcount', 9);
        sync();
        ana.sheet.apply([{ op: 'update-column', colId: 'c2', patch: { width: 300, title: 'People' } }], 'ana');
        undo(ana);
        expect(ana.sheet.snapshot().columns[1]).toEqual({ id: 'c2', title: 'Headcount', type: 'number' });
    });
});
