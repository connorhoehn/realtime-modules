import { MAX_SHEET_COLUMNS, MAX_SHEET_ROWS, sheetFromCsv, sheetToCsv } from '../../src/sheet';
import { colId, makePeer, set, table } from './helpers';

const BOM = '\uFEFF';
const roundTrip = (csv: string) => sheetToCsv(makePeer('ana', sheetFromCsv(csv)).sheet.snapshot());
const typeOf = (values: string[]) => sheetFromCsv(['V', ...values].join('\n')).columns[0];

describe('sheetFromCsv', () => {
    it('reads quotes, commas and line breaks inside a field', () => {
        const seed = sheetFromCsv('Name,Note\r\n"Ruiz, Ana","She said ""yes""\r\nand left"\r\nBen,6" pipe\r\n');
        expect(seed.columns.map((column) => column.title)).toEqual(['Name', 'Note']);
        expect(seed.rows).toEqual([['Ruiz, Ana', 'She said "yes"\r\nand left'], ['Ben', '6" pipe']]);
    });

    it.each([['\r\n'], ['\n'], ['\r']])('reads lines ending in %j, with a byte order mark and without a last line ending', (end) => {
        expect(sheetFromCsv(`${BOM}Name,Age${end}Zoë,41${end}${end}Ben,7`)).toEqual({
            columns: [{ title: 'Name', type: 'text' }, { title: 'Age', type: 'number' }],
            rows: [['Zoë', 41], ['Ben', 7]],
        });
    });

    it('fills in short rows and names columns that have no title', () => {
        const seed = sheetFromCsv('A,,C\n1\n1,2,3,4');
        expect(seed.columns.map((column) => column.title)).toEqual(['A', 'Column 2', 'C', 'Column 4']);
        expect(seed.rows).toEqual([[1, null, null, null], [1, 2, 3, 4]]);
    });

    it('reads an empty file, and one with only titles', () => {
        expect(sheetFromCsv('')).toEqual({ columns: [], rows: [] });
        expect(sheetFromCsv('A,B')).toEqual({ columns: [{ title: 'A', type: 'text' }, { title: 'B', type: 'text' }], rows: [] });
    });

    it('guesses types', () => {
        expect(typeOf(['1', '-2.5', '1,200', '1.5e2'].map((v) => `"${v}"`))!.type).toBe('number');
        expect(typeOf(['1', '2', '3', '4', 'TBD'])!.type).toBe('number');
        expect(typeOf(['yes', 'no', 'Yes'])!.type).toBe('check');
        expect(typeOf(['2026-01-02', '2026-3-4'])!.type).toBe('date');
        expect(typeOf(['open', 'done', 'open', 'open', 'done', 'open'])).toEqual({ title: 'V', type: 'choice', choices: ['open', 'done'] });
        expect(typeOf(['Ana', 'Ben', 'Chen'])!.type).toBe('text');
        expect(typeOf(['=SUM(V)'])!.type).toBe('number');
    });

    it('keeps codes as text: 007, 12E4 and twenty digits are not numbers', () => {
        for (const code of ['007', '12E4', '12345678901234567890']) {
            const seed = sheetFromCsv(`V\n${code}\n12`);
            expect(seed.columns[0]!.type).toBe('text');
            expect(seed.rows[0]).toEqual([code]);
        }
    });

    it('reads 3/4/2026 only where some date shows which number is the day', () => {
        expect(sheetFromCsv('V\n3/4/2026\n25/12/2026').rows).toEqual([['2026-04-03'], ['2026-12-25']]);
        expect(sheetFromCsv('V\n3/4/2026\n12/25/2026').rows).toEqual([['2026-03-04'], ['2026-12-25']]);
        expect(sheetFromCsv('V\n3/4/2026\n5/6/2026')).toMatchObject({ columns: [{ type: 'text' }], rows: [['3/4/2026'], ['5/6/2026']] });
        expect(sheetFromCsv('V\n2026-02-30\n2026-02-31').columns[0]!.type).toBe('text');
    });

    it('stops at the limits and says what it left out', () => {
        const csv = ['A', ...Array.from({ length: MAX_SHEET_ROWS + 3 }, () => 'x')].join('\n');
        const seed = sheetFromCsv(csv);
        expect(seed.rows).toHaveLength(MAX_SHEET_ROWS);
        expect(seed.dropped).toEqual({ rows: 3, columns: 0 });
        expect(sheetFromCsv(`${'x,'.repeat(MAX_SHEET_COLUMNS)}x`).dropped).toEqual({ rows: 0, columns: 1 });
    });
});

describe('sheetToCsv', () => {
    it('comes back as it was', () => {
        const csv = `${BOM}Name,Note,Count,Ok,Day\r\n"Ruiz, Ana","two\r\nlines ""here""",-5,TRUE,2026-01-02\r\nBen,,1200,FALSE,\r\n`;
        expect(roundTrip(csv)).toBe(csv);
        expect(sheetFromCsv(roundTrip(csv))).toEqual(sheetFromCsv(csv));
    });

    it('makes text that starts a formula safe and leaves numbers alone', () => {
        const peer = makePeer('ana', { columns: [{ title: '=Danger', type: 'text' }, { title: 'N', type: 'number' }], rows: [] });
        const values = ["'=HYPERLINK(\"http://x\")", '+1 555 0100', '-tbd', '@ana', '-5', '+7', 'a=b'];
        const { inserted } = peer.sheet.apply([{ op: 'insert-rows', count: values.length }], 'ana');
        values.forEach((value, i) => set(peer, inserted[i]!, '=Danger', value));
        set(peer, inserted[0]!, 'N', -3.5);
        const csv = sheetToCsv(peer.sheet.snapshot());
        expect(csv.slice(1).split('\r\n')).toEqual([
            "'=Danger,N", '"\'=HYPERLINK(""http://x"")",-3.5', "'+1 555 0100,", "'-tbd,", "'@ana,", '-5,', '+7,', 'a=b,', '',
        ]);
        const back = makePeer('ben', sheetFromCsv(csv)).sheet.snapshot();
        expect(table(back).titles).toEqual(['=Danger', 'N']);
        expect(table(back).rows.map(([text]) => text)).toEqual(['=HYPERLINK("http://x")', '+1 555 0100', '-tbd', '@ana', '-5', '+7', 'a=b']);
    });

    it('writes results, not formulas, and a view its own rows', () => {
        const peer = makePeer('ana', sheetFromCsv('Name,Cost\nAna,3\nBen,1\nTotal,=SUM(Cost)\nBad,=1/0'));
        const snapshot = peer.sheet.snapshot();
        expect(sheetToCsv(snapshot)).toBe(`${BOM}Name,Cost\r\nAna,3\r\nBen,1\r\nTotal,#ERROR\r\nBad,#ERROR\r\n`);
        set(peer, 'r4', 'Cost', null);
        const cost = colId(snapshot, 'Cost');
        const view = { sort: [{ colId: cost, dir: 'desc' as const }], filters: [{ colId: cost, op: 'not-empty' as const }], query: '' };
        expect(sheetToCsv(peer.sheet.snapshot(), view)).toBe(`${BOM}Name,Cost\r\nTotal,4\r\nAna,3\r\nBen,1\r\n`);
    });
});
