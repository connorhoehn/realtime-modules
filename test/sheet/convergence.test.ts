// Two people at once. Every case runs the edits on separate copies, exchanges
// them in both orders, and checks the copies agree and nothing was lost.

import * as Y from 'yjs';
import { seedSheet, type SheetOp } from '../../src/sheet';
import { TEAM, colId, makePeer, send, set, syncAll, table, type Peer } from './helpers';

/** Runs both edits apart, then lets each order of arrival decide on its own pair of copies. */
function together(ana: (peer: Peer) => void, ben: (peer: Peer) => void): Peer {
    const a = makePeer('ana', TEAM);
    const b = makePeer('ben', TEAM);
    ana(a);
    ben(b);
    const third = makePeer('third');
    const fourth = makePeer('fourth');
    send(a, third); send(b, third);
    send(b, fourth); send(a, fourth);
    syncAll(a, b);
    const all = [a, b, third, fourth].map((peer) => ({ ids: peer.sheet.snapshot().rowIds, ...table(peer.sheet.snapshot()) }));
    for (const one of all) expect(one).toEqual(all[0]);
    return a;
}
const rowsOf = (peer: Peer) => table(peer.sheet.snapshot()).rows;
const order = (peer: Peer) => rowsOf(peer).map(([name]) => name ?? '-').join(' ');
const apply = (...ops: SheetOp[]) => (peer: Peer) => void peer.sheet.apply(ops, peer.name);

describe('two people at once', () => {
    it('edits to different cells of one row both stay', () => {
        const peer = together((p) => set(p, 'r1', 'Headcount', 30), (p) => set(p, 'r1', 'Status', 'late'));
        expect(rowsOf(peer)[0]).toEqual(['Ana', 30, 'late']);
    });

    it('an edit to the same cell ends on one of the two, for everybody', () => {
        const peer = together((p) => set(p, 'r1', 'Headcount', 30), (p) => set(p, 'r1', 'Headcount', 40));
        expect([30, 40]).toContain(rowsOf(peer)[0]![1]);
    });

    it('a cell emptied while somebody writes it keeps what was written', () => {
        const peer = together((p) => set(p, 'r1', 'Headcount', null), (p) => set(p, 'r1', 'Headcount', 40));
        expect(rowsOf(peer)[0]![1]).toBe(40);
    });

    it('an edit follows its row through a sort for everyone', () => {
        const peer = together(apply({ op: 'apply-order', rowIds: ['r4', 'r3', 'r2', 'r1'] }), (p) => set(p, 'r1', 'Status', 'edited'));
        expect(order(peer)).toBe('Dee Chen Ben Ana');
        expect(rowsOf(peer)[3]).toEqual(['Ana', 3, 'edited']);
    });

    it('two sorts for everyone end as one of them, not a mix, and lose no row', () => {
        const peer = together(apply({ op: 'apply-order', rowIds: ['r4', 'r3', 'r2', 'r1'] }), apply({ op: 'apply-order', rowIds: ['r2', 'r1', 'r4', 'r3'] }));
        expect(['Dee Chen Ben Ana', 'Ben Ana Dee Chen']).toContain(order(peer));
    });

    it('rows added in one place by both stay in two blocks', () => {
        const insert = (tag: string) => (p: Peer) => {
            const { inserted } = p.sheet.apply([{ op: 'insert-rows', before: 'r2', count: 3 }], p.name);
            inserted.forEach((rowId, i) => set(p, rowId, 'Name', `${tag}${i}`));
        };
        const peer = together(insert('a'), insert('b'));
        expect(['Ana a0 a1 a2 b0 b1 b2 Ben Chen Dee', 'Ana b0 b1 b2 a0 a1 a2 Ben Chen Dee']).toContain(order(peer));
    });

    it('a row added during a sort for everyone is there, with its values', () => {
        const peer = together(apply({ op: 'apply-order', rowIds: ['r4', 'r3', 'r2', 'r1'] }), (p) => {
            const { inserted } = p.sheet.apply([{ op: 'insert-rows', before: 'r2', count: 1 }], p.name);
            set(p, inserted[0]!, 'Name', 'New');
        });
        // Added second, so it is still second.
        expect(order(peer)).toBe('Dee New Chen Ben Ana');
    });

    it('a deleted row stays deleted when somebody sorts at the same moment', () => {
        const peer = together(apply({ op: 'delete-rows', rowIds: ['r2'] }), apply({ op: 'apply-order', rowIds: ['r4', 'r3', 'r2', 'r1'] }));
        expect(order(peer)).toBe('Dee Chen Ana');
    });

    it('an edit to a row that is being deleted comes back with the row', () => {
        const a = makePeer('ana', TEAM);
        const b = makePeer('ben', TEAM);
        apply({ op: 'delete-rows', rowIds: ['r1'] })(a);
        set(b, 'r1', 'Headcount', 99);
        syncAll(a, b);
        expect(order(b)).toBe('Ben Chen Dee');
        a.sheet.undoManager.undo();
        syncAll(a, b);
        for (const peer of [a, b]) expect(rowsOf(peer)[0]).toEqual(['Ana', 99, 'open']);
    });

    it('a column renamed by one and resized or retyped by the other gets both', () => {
        const update = (patch: object) => (p: Peer) => apply({ op: 'update-column', colId: 'c2', patch })(p);
        const peer = together(update({ title: 'People' }), update({ width: 200, type: 'text' }));
        expect(peer.sheet.snapshot().columns[1]).toEqual({ id: 'c2', title: 'People', type: 'text', width: 200 });
    });

    it('an edit during a type change is not overwritten by it', () => {
        const peer = together(apply({ op: 'update-column', colId: 'c2', patch: { type: 'text' } }), (p) => set(p, 'r1', 'Headcount', 30));
        expect(rowsOf(peer).map((row) => row[1])).toEqual(['30', '1', '2', '5']);
    });

    it('two columns added under one title read as two titles', () => {
        const add = apply({ op: 'insert-column', column: { title: 'Cost', type: 'number' } });
        expect(table(together(add, add).sheet.snapshot()).titles).toEqual(['Name', 'Headcount', 'Status', 'Cost', 'Cost 2']);
    });

    it('a formula written while its column is renamed still finds it', () => {
        const peer = together(
            apply({ op: 'update-column', colId: 'c2', patch: { title: 'People' } }),
            (p) => set(p, 'r1', 'Status', '=SUM(Headcount)'),
        );
        expect(rowsOf(peer)[0]![2]).toBe(11);
        expect(peer.sheet.snapshot().cell('r1', 'c3')?.f).toBe('=SUM(People)');
    });

    it('a value can arrive before the column and row it is in', () => {
        const a = makePeer('ana', TEAM);
        const b = makePeer('ben');
        syncAll(a, b);
        const late = makePeer('late');
        send(a, late);
        const [column, row] = a.sheet.apply([{ op: 'insert-column', column: { title: 'Cost', type: 'number' } }, { op: 'insert-rows', count: 1 }], 'ana').inserted;
        send(a, b);
        const updates: Uint8Array[] = [];
        b.ydoc.on('update', (update: Uint8Array) => updates.push(update));
        b.sheet.apply([{ op: 'set', cells: [{ rowId: row!, colId: column!, value: '1,500' }] }], 'ben');
        Y.applyUpdate(late.ydoc, updates[0]!, 'network');
        expect(late.sheet.snapshot().rowIds).toHaveLength(4);
        send(a, late);
        expect(rowsOf(late).at(-1)).toEqual([null, null, null, 1500]);
    });

    it('the same seed written twice is one sheet, and an edit on top of either copy stays', () => {
        const a = makePeer('ana', TEAM);
        set(a, 'r1', 'Headcount', 30);
        for (let i = 0; i < 5; i++) {
            const late = makePeer('ben', TEAM);
            syncAll(a, late);
            expect(rowsOf(late)).toHaveLength(4);
            expect(rowsOf(late)[0]![1]).toBe(30);
        }
        expect(seedSheet(a.ydoc, TEAM)).toBe(false);
    });
});

describe('many edits in any order of arrival', () => {
    /** A small repeatable generator, so a failure can be run again. */
    const random = (seed: number) => () => ((seed = (seed * 48_271) % 2_147_483_647) - 1) / 2_147_483_646;

    it.each([1, 2, 3, 4, 5, 6, 7, 8])('three people, 120 changes each, updates shuffled and doubled (run %i)', (run) => {
        const next = random(run * 7_919);
        const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
        const peers = ['ana', 'ben', 'chen'].map((name) => makePeer(name, TEAM));
        const inbox = peers.map((): Uint8Array[] => []);
        peers.forEach((peer, i) => peer.ydoc.on('update', (update: Uint8Array, origin: unknown) => {
            if (origin !== 'network') inbox.forEach((box, j) => j !== i && box.push(update));
        }));
        const deliver = (j: number, share: number) => {
            const box = inbox[j]!.sort(() => next() - 0.5);
            for (const update of box.splice(0, Math.ceil(box.length * share))) {
                Y.applyUpdate(peers[j]!.ydoc, update, 'network');
                if (next() < 0.2) Y.applyUpdate(peers[j]!.ydoc, update, 'network');
            }
        };

        /** The last value written to each cell by somebody who had seen every earlier one is hard to track; a cell only one person writes is not. */
        const own = new Map<string, number>();
        const deleted = new Set<string>();
        for (let step = 0; step < 120; step++) {
            peers.forEach((peer, i) => {
                const { rowIds, columns } = peer.sheet.snapshot();
                const kind = next();
                if (kind < 0.55 && rowIds.length > 0) {
                    const rowId = pick(rowIds);
                    const value = run * 1_000_000 + step * 10 + i;
                    // Each person has a column of their own, so what they last wrote there must be what everybody reads.
                    peer.sheet.apply([{ op: 'set', cells: [{ rowId, colId: `c${i + 1}`, value }] }], peer.name);
                    own.set(`${rowId} c${i + 1}`, value);
                } else if (kind < 0.7) {
                    peer.sheet.apply([{ op: 'insert-rows', count: 1 + Math.floor(next() * 3), before: next() < 0.7 ? pick(rowIds) : undefined }], peer.name);
                } else if (kind < 0.78 && rowIds.length > 6) {
                    const rowId = pick(rowIds);
                    peer.sheet.apply([{ op: 'delete-rows', rowIds: [rowId] }], peer.name);
                    deleted.add(rowId);
                } else if (kind < 0.9) {
                    peer.sheet.apply([{ op: 'apply-order', rowIds: [...rowIds].sort(() => next() - 0.5) }], peer.name);
                } else {
                    peer.sheet.apply([{ op: 'update-column', colId: pick(columns).id, patch: { width: Math.floor(next() * 300) } }], peer.name);
                }
                if (next() < 0.3) deliver(i, 0.5);
            });
        }
        peers.forEach((_, i) => deliver(i, 1));

        const late = makePeer('late');
        send(peers[0]!, late);
        const [first, ...others] = [...peers, late].map((peer) => ({
            columns: peer.sheet.snapshot().columns, ids: peer.sheet.snapshot().rowIds, rows: rowsOf(peer),
        }));
        for (const other of others) expect(other).toEqual(first);

        const { rowIds, cell } = late.sheet.snapshot();
        expect(new Set(rowIds).size).toBe(rowIds.length);
        for (const rowId of deleted) expect(rowIds).not.toContain(rowId);
        for (const [key, value] of own) {
            const [rowId, column] = key.split(' ') as [string, string];
            if (deleted.has(rowId)) continue;
            expect(rowIds).toContain(rowId);
            // The Name and Status columns are text.
            expect(Number(cell(rowId, column)?.v)).toBe(value);
        }
    });
});
