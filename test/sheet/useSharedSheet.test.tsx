/**
 * @jest-environment jsdom
 */
// Two people with the hook mounted, over two documents and two real
// `y-protocols` awareness instances that relay to each other as the gateway
// does.

import { act, renderHook } from '@testing-library/react';
import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness';
import { EMPTY_VIEW, evaluate, seedSheet, viewRows } from '../../src/sheet';
import { useSharedSheet, type SheetActor } from '../../src/sheet/client';
import { TEAM } from './helpers';

const ANA: SheetActor = { id: 'ana', name: 'Ana', color: '#a00' };
const BEN: SheetActor = { id: 'ben', name: 'Ben', color: '#00b' };

function connect() {
    const docs = [new Y.Doc(), new Y.Doc()] as const;
    const awareness = docs.map((doc) => new Awareness(doc)) as [Awareness, Awareness];
    [[0, 1], [1, 0]].forEach(([from, to]) => {
        docs[from!]!.on('update', (update: Uint8Array, origin: unknown) => {
            if (origin !== 'network') Y.applyUpdate(docs[to!]!, update, 'network');
        });
        awareness[from!]!.on('update', (_: unknown, origin: unknown) => {
            if (origin === 'network') return;
            applyAwarenessUpdate(awareness[to!]!, encodeAwarenessUpdate(awareness[from!]!, [docs[from!]!.clientID]), 'network');
        });
    });
    return { docs, awareness };
}

describe('useSharedSheet', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const open = () => {
        const { docs, awareness } = connect();
        seedSheet(docs[0], TEAM);
        const ana = renderHook(({ actor }) => useSharedSheet({ ydoc: docs[0], awareness: awareness[0], actor }), { initialProps: { actor: ANA } });
        const ben = renderHook(() => useSharedSheet({ ydoc: docs[1], awareness: awareness[1], actor: BEN }));
        const settle = () => act(() => void jest.advanceTimersByTime(200));
        settle();
        return { ana, ben, settle };
    };

    it('shows both people one sheet, with who wrote what', () => {
        const { ana, ben } = open();
        act(() => void ana.result.current.apply([{ op: 'set', cells: [{ rowId: 'r1', colId: 'c2', value: '=SUM(Headcount)' }] }]));
        const { snapshot } = ben.result.current;
        expect(snapshot.cell('r1', 'c2')).toMatchObject({ f: '=SUM(Headcount)', by: 'ana' });
        expect(evaluate(snapshot, 'r1', 'c2')).toBe(8);
    });

    it('is empty and refuses changes until there is a document', () => {
        const { result, rerender } = renderHook(({ ydoc }: { ydoc: Y.Doc | null }) => useSharedSheet({ ydoc, actor: ANA }), { initialProps: { ydoc: null as Y.Doc | null } });
        expect(result.current.snapshot.rowIds).toEqual([]);
        expect(result.current.apply([{ op: 'insert-rows', count: 1 }]).refused).toEqual([{ op: 0, message: 'The sheet is still opening.' }]);
        const ydoc = new Y.Doc();
        seedSheet(ydoc, TEAM);
        rerender({ ydoc });
        expect(result.current.snapshot.rowIds).toHaveLength(4);
        expect(result.current.peers).toEqual([]);
    });

    it('keeps a sort to the person until it is applied for everyone', () => {
        const { ana, ben } = open();
        const sort = [{ colId: 'c2', dir: 'asc' as const }];
        const filters = [{ colId: 'c3', op: 'is' as const, value: 'open' }];
        act(() => ana.result.current.setView({ sort, filters, query: '' }));
        expect(viewRows(ana.result.current.snapshot, ana.result.current.view)).toEqual(['r3', 'r1']);
        expect(ben.result.current.snapshot.rowIds).toEqual(['r1', 'r2', 'r3', 'r4']);
        expect(ben.result.current.view).toEqual(EMPTY_VIEW);

        act(() => ana.result.current.applyViewForEveryone());
        // Every row by headcount, the filtered ones too.
        expect(ben.result.current.snapshot.rowIds).toEqual(['r2', 'r3', 'r1', 'r4']);
        expect(ana.result.current.view).toEqual({ sort: [], filters, query: '' });
        act(() => ana.result.current.undo());
        expect(ben.result.current.snapshot.rowIds).toEqual(['r1', 'r2', 'r3', 'r4']);
    });

    it('undoes and redoes only this person’s changes', () => {
        const { ana, ben } = open();
        const headcounts = () => ben.result.current.snapshot.rowIds.map((rowId) => ben.result.current.snapshot.cell(rowId, 'c2')?.v);
        act(() => void ana.result.current.apply([{ op: 'set', cells: [{ rowId: 'r1', colId: 'c2', value: 10 }] }]));
        act(() => void ben.result.current.apply([{ op: 'set', cells: [{ rowId: 'r2', colId: 'c2', value: 20 }] }]));
        act(() => ana.result.current.undo());
        expect(headcounts()).toEqual([3, 20, 2, 5]);
        act(() => ana.result.current.redo());
        expect(headcounts()).toEqual([10, 20, 2, 5]);
    });

    it('shows who else is here and the cell they are on, through a rename and until they leave', () => {
        const { ana, ben, settle } = open();
        expect(ben.result.current.peers).toEqual([ANA]);
        act(() => ana.result.current.setActiveCell({ rowId: 'r2', colId: 'c1', editing: true }));
        settle();
        expect(ben.result.current.peers).toEqual([{ ...ANA, rowId: 'r2', colId: 'c1', editing: true }]);
        ana.rerender({ actor: { ...ANA, name: 'Ana Ruiz' } });
        settle();
        expect(ben.result.current.peers).toEqual([{ ...ANA, name: 'Ana Ruiz', rowId: 'r2', colId: 'c1', editing: true }]);
        act(() => ana.result.current.setActiveCell(null));
        settle();
        expect(ben.result.current.peers).toEqual([{ ...ANA, name: 'Ana Ruiz' }]);
        ana.unmount();
        settle();
        expect(ben.result.current.peers).toEqual([]);
    });

    it('lists somebody with two windows open once, on the cell they are on', () => {
        const awareness = new Awareness(new Y.Doc());
        [undefined, 'r3', undefined].forEach((rowId, i) => {
            const other = new Awareness(new Y.Doc());
            other.setLocalState({ sheet: { sheet: 'sheet', user: BEN, ...(rowId && { rowId, colId: 'c1' }), t: i } });
            applyAwarenessUpdate(awareness, encodeAwarenessUpdate(other, [other.clientID]), 'network');
        });
        const { result } = renderHook(() => useSharedSheet({ ydoc: null, awareness, actor: ANA }));
        expect(result.current.peers).toEqual([{ ...BEN, rowId: 'r3', colId: 'c1' }]);
    });

    it('names the cells somebody else just changed, not your own and not the sheet arriving', () => {
        const { ana, ben } = open();
        expect(ben.result.current.changedCells).toEqual([]);
        act(() => void ana.result.current.apply([{ op: 'set', cells: [{ rowId: 'r1', colId: 'c1', value: 'Anna' }] }]));
        expect(ben.result.current.changedCells).toEqual([{ rowId: 'r1', colId: 'c1' }]);
        expect(ana.result.current.changedCells).toEqual([]);
    });
});
