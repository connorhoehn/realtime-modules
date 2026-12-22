// Results are carried from one snapshot to the next and only what a change
// reaches is worked out again. These check it against starting from nothing,
// and that it is quick enough to do on every keystroke.

import * as Y from 'yjs';
import { MAX_SHEET_ROWS, evaluate, openSheet, seedSheet, type SheetOp, type SheetSeed, type SheetSnapshot } from '../../src/sheet';
import { colId, makePeer, set, table } from './helpers';

/** The same cells as a snapshot nothing has been worked out for. */
const unread = (snapshot: SheetSnapshot): SheetSnapshot => ({ ...snapshot });

describe('results after a change', () => {
    it('are the ones a fresh start gives, through 400 changes of every kind', () => {
        const peer = makePeer('ana', {
            columns: ['A', 'B', 'C', 'D', 'E'].map((title) => ({ title, type: 'number' })),
            rows: Array.from({ length: 12 }, (_, i) => [i, i * 2, null, null, null]),
        });
        let seed = 11;
        const next = () => ((seed = (seed * 48_271) % 2_147_483_647) - 1) / 2_147_483_646;
        const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
        const formulas = [
            '=[A] + [B]', '=SUM(A)', '=SUM(C) - [B]', '=COUNTIF(B, > [A])', '=IF([C] > 10, SUM(D), [E])',
            '=AVERAGE(E)', '=MAX(B, C)', '=[D]', '=COUNTIF(C, "")', '=1 / [A]', '=SUM(Missing)',
        ];
        for (let step = 0; step < 400; step++) {
            const { rowIds, columns } = peer.sheet.snapshot();
            const kind = next();
            const cell = { rowId: pick(rowIds), colId: pick(columns).id };
            const op: SheetOp =
                kind < 0.4 ? { op: 'set', cells: [{ ...cell, value: pick(formulas) }] }
                : kind < 0.75 ? { op: 'set', cells: [{ ...cell, value: next() < 0.2 ? null : Math.floor(next() * 20) }] }
                : kind < 0.82 ? { op: 'insert-rows', count: 1 }
                : kind < 0.88 && rowIds.length > 6 ? { op: 'delete-rows', rowIds: [cell.rowId] }
                : kind < 0.94 ? { op: 'apply-order', rowIds: [...rowIds].reverse() }
                : { op: 'update-column', colId: cell.colId, patch: { type: pick(['number', 'text'] as const) } };
            if (next() < 0.15) peer.sheet.undoManager.undo();
            else peer.sheet.apply([op], 'ana');
            const now = peer.sheet.snapshot();
            expect({ step, ...table(now) }).toEqual({ step, ...table(unread(now)) });
        }
    });

    it('work out a filled-down column again only where its row changed', () => {
        const peer = makePeer('ana', {
            columns: [{ title: 'Price', type: 'number' }, { title: 'Twice', type: 'number' }],
            rows: Array.from({ length: 50 }, (_, i) => [i, '=[Price] * 2']),
        });
        const twice = colId(peer.sheet.snapshot(), 'Twice');
        const reads: string[] = [];
        // Watches the cells a formula reads by standing in for the snapshot's own.
        const watch = (snapshot: SheetSnapshot) => {
            const { cell } = snapshot;
            snapshot.cell = (rowId, id) => {
                reads.push(rowId);
                return cell(rowId, id);
            };
            return snapshot;
        };
        table(peer.sheet.snapshot());
        set(peer, 'r7', 'Price', 100);
        const after = watch(peer.sheet.snapshot());
        expect(after.rowIds.map((rowId) => evaluate(after, rowId, twice))[6]).toBe(200);
        expect([...new Set(reads)]).toEqual(['r7']);
    });
});

describe('a full sheet: 5,000 rows, 20 columns, a total under each', () => {
    const COLUMNS = 20;
    const seed: SheetSeed = {
        columns: Array.from({ length: COLUMNS }, (_, c) => ({ title: `Col ${c + 1}`, type: 'number' })),
        rows: [
            ...Array.from({ length: MAX_SHEET_ROWS - 1 }, (_, r) => Array.from({ length: COLUMNS }, (_, c) => r * COLUMNS + c)),
            Array.from({ length: COLUMNS }, (_, c) => `=SUM(Col ${c + 1})`),
        ],
    };
    /** Processor time, so a busy machine does not count against the sheet. */
    const time = (work: () => void) => {
        const start = process.cpuUsage();
        work();
        const { user, system } = process.cpuUsage(start);
        return (user + system) / 1_000;
    };

    it('works out every total at once and after an edit without anybody noticing', () => {
        const ydoc = new Y.Doc();
        seedSheet(ydoc, seed);
        const sheet = openSheet(ydoc);
        const total = `r${MAX_SHEET_ROWS}`;
        const totals = () => sheet.snapshot().columns.map(({ id }) => evaluate(sheet.snapshot(), total, id));
        const first = time(totals);

        const edits = Array.from({ length: 50 }, (_, i) =>
            time(() => {
                sheet.apply([{ op: 'set', cells: [{ rowId: `r${i * 90 + 1}`, colId: `c${(i % COLUMNS) + 1}`, value: i }] }], 'ana');
                totals();
            }),
        ).sort((a, b) => a - b);

        const c1 = sheet.snapshot().rowIds.slice(0, -1).reduce((sum, rowId) => sum + Number(sheet.snapshot().cell(rowId, 'c1')?.v), 0);
        expect(totals()[0]).toBe(c1);
        // About 80 and 3 when this was written; the room is for a slower machine.
        expect(first).toBeLessThan(1_000);
        expect(edits[25]).toBeLessThan(50);
    }, 60_000);
});
