// Two or more copies of one sheet that exchange updates when a test says so.

import * as Y from 'yjs';
import { evaluate, openSheet, seedSheet, type Sheet, type SheetSeed, type SheetSnapshot, type SheetValue } from '../../src/sheet';

export interface Peer {
    ydoc: Y.Doc;
    sheet: Sheet;
    name: string;
}

export const TEAM: SheetSeed = {
    columns: [{ title: 'Name', type: 'text' }, { title: 'Headcount', type: 'number' }, { title: 'Status', type: 'text' }],
    rows: [['Ana', 3, 'open'], ['Ben', 1, 'done'], ['Chen', 2, 'open'], ['Dee', 5, 'done']],
};

export function makePeer(name: string, seed?: SheetSeed): Peer {
    const ydoc = new Y.Doc();
    if (seed) seedSheet(ydoc, seed);
    return { ydoc, sheet: openSheet(ydoc), name };
}

/** Sends `from`'s state to `to`, as a provider would: with an origin that is not the sheet's. */
export const send = (from: Peer, to: Peer): void => Y.applyUpdate(to.ydoc, Y.encodeStateAsUpdate(from.ydoc, Y.encodeStateVector(to.ydoc)), 'network');

export function syncAll(...peers: Peer[]): void {
    for (let round = 0; round < 2; round++) for (const from of peers) for (const to of peers) if (from !== to) send(from, to);
}

export const colId = (snapshot: SheetSnapshot, title: string): string => {
    const found = snapshot.columns.find((column) => column.title === title);
    if (!found) throw new Error(`no column ${title} in ${snapshot.columns.map((column) => column.title).join(', ')}`);
    return found.id;
};

/** The sheet as titles and rows of results, to compare copies and read expectations. */
export function table(snapshot: SheetSnapshot): { titles: string[]; rows: unknown[][] } {
    return {
        titles: snapshot.columns.map((column) => column.title),
        rows: snapshot.rowIds.map((rowId) => snapshot.columns.map(({ id }) => evaluate(snapshot, rowId, id))),
    };
}

export const set = (peer: Peer, rowId: string, title: string, value: SheetValue) =>
    peer.sheet.apply([{ op: 'set', cells: [{ rowId, colId: colId(peer.sheet.snapshot(), title), value }] }], peer.name);
