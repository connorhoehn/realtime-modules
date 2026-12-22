import * as Y from 'yjs';
import { editedSheets, openSheet, seedSheet } from '../../src/sheet';

const TEAMS = { columns: [{ title: 'Team', type: 'text' as const }, { title: 'People', type: 'number' as const }], rows: [['Timetables', 9], ['Tickets', 12]] };

/** A person's document and the server's, which hears each of their changes as an update. */
function seats() {
    const person = new Y.Doc();
    const server = new Y.Doc();
    const heard: string[][] = [];
    server.on('update', (_u: Uint8Array, _o: unknown, _d: Y.Doc, transaction: Y.Transaction) => heard.push(editedSheets(transaction)));
    person.on('update', (update: Uint8Array) => Y.applyUpdate(server, update));
    return { person, heard };
}

describe('editedSheets', () => {
    it('names the sheet somebody changed, and not the opening of one from its file', () => {
        const { person, heard } = seats();
        seedSheet(person, TEAMS, 'teams');
        seedSheet(person, TEAMS, 'teams-2');
        const sheet = openSheet(person, 'teams-2');
        const { rowIds, columns } = sheet.snapshot();
        sheet.apply([{ op: 'set', cells: [{ rowId: rowIds[0]!, colId: columns[1]!.id, value: 10 }] }], 'ana');
        expect(heard).toEqual([[], [], ['teams-2']]);
    });

    it('counts a removed row', () => {
        const { person, heard } = seats();
        seedSheet(person, TEAMS, 'teams');
        const sheet = openSheet(person, 'teams');
        sheet.apply([{ op: 'delete-rows', rowIds: [sheet.snapshot().rowIds[1]!] }], 'ana');
        expect(heard).toEqual([[], ['teams']]);
    });

    it('leaves the rest of the document as it is', () => {
        const { person, heard } = seats();
        seedSheet(person, TEAMS, 'teams');
        person.getText('notes').insert(0, 'Who runs Tickets?');
        expect(heard).toEqual([[], []]);
    });
});
