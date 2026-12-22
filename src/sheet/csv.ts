// realtime-modules/src/sheet/csv.ts
//
// A sheet from a CSV file, and back. In: commas, quoted fields with commas,
// quotes and line breaks in them, any line ending, a byte order mark. Out: the
// same, safe to open in a spreadsheet program.

import { evaluate } from './calc';
import { MAX_SHEET_COLUMNS, MAX_SHEET_ROWS, type SheetColumn, type SheetColumnType, type SheetSeed, type SheetSnapshot, type SheetValue, type SheetView } from './types';
import { READ_AS, escapeFormulaText, isSheetError, isoDate, parseCheck, parseDate, parseNumber, unescapeFormulaText, valueText } from './values';
import { viewRows } from './view';

const BYTE_ORDER_MARK = '\uFEFF';

/** Records of a CSV text. A quote only opens a quoted field at its start, as in 6" pipe. */
function readRecords(text: string): string[][] {
    const records: string[][] = [];
    let record: string[] = [];
    let at = text.startsWith(BYTE_ORDER_MARK) ? 1 : 0;
    const field = /"([^"]*(?:""[^"]*)*)(?:"|$)([^,\r\n]*)|([^,\r\n]*)/y;
    const separator = /,|\r\n|\n|\r|$/y;
    while (at < text.length || record.length > 0) {
        field.lastIndex = at;
        const m = field.exec(text)!;
        record.push(m[1] !== undefined ? m[1].replaceAll('""', '"') + m[2] : m[3]!);
        separator.lastIndex = field.lastIndex;
        const end = separator.exec(text)![0];
        at = separator.lastIndex;
        if (end === ',') continue;
        records.push(record);
        record = [];
    }
    return records;
}

/**
 * Whether a column written like 3/4/2026 puts the day first. Only a day past
 * the twelfth can tell; without one the column stays text, because guessing
 * would quietly swap days and months.
 */
function readSlashDates(values: readonly string[]): ((text: string) => string | undefined) | undefined {
    const parts = values.map((text) => /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text)?.slice(1).map(Number)).filter((m) => m !== undefined);
    const dayFirst = parts.some(([first]) => first! > 12);
    const monthFirst = parts.some(([, second]) => second! > 12);
    if (dayFirst === monthFirst) return undefined;
    return (text) => {
        const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
        if (!m) return parseDate(text);
        const [first, second, year] = m.slice(1).map(Number) as [number, number, number];
        return dayFirst ? isoDate(year, second, first) : isoDate(year, first, second);
    };
}

/** 007, 12E4 and a twenty-digit reference are codes: as numbers they would be changed for good. */
const isCode = (text: string): boolean => /^[-+]?0\d|^\d+e\d+$/i.test(text) || (/^[-+]?\d+$/.test(text) && !Number.isSafeInteger(Number(text)));

/** Most of a column is enough for numbers and dates: "TBD" among them still reads as text in its own cell. */
const MOSTLY = 0.8;
const MAX_CHOICES = 8;
const MAX_CHOICE_LENGTH = 24;

interface Guess {
    type: SheetColumnType;
    choices?: string[];
    read(text: string): SheetValue;
}

/** Works out what a column holds from its values, or takes a column of nothing but formulas for numbers. */
function guessColumn(texts: readonly string[]): Guess {
    const filled = texts.filter((text) => text !== '');
    const values = filled.filter((text) => !text.startsWith('='));
    if (values.length === 0) return filled.length > 0 ? { type: 'number', read: READ_AS.number } : { type: 'text', read: READ_AS.text };
    const share = (test: (text: string) => boolean) => values.filter(test).length / values.length;

    if (share((text) => parseCheck(text) !== undefined) === 1) return { type: 'check', read: READ_AS.check };
    if (share((text) => parseNumber(text) !== undefined) >= MOSTLY && !values.some(isCode)) return { type: 'number', read: READ_AS.number };
    const readDate = readSlashDates(values) ?? parseDate;
    if (share((text) => readDate(text) !== undefined) >= MOSTLY) return { type: 'date', read: (text) => readDate(text) ?? text };
    const choices = [...new Set(values)];
    // The same few short words over and over: a status, a team, a priority.
    if (choices.length <= MAX_CHOICES && choices.length * 3 <= values.length && choices.every((text) => text.length <= MAX_CHOICE_LENGTH)) {
        return { type: 'choice', choices, read: READ_AS.choice };
    }
    return { type: 'text', read: READ_AS.text };
}

/**
 * Reads a CSV file. The first record is the column titles; the types are
 * guessed. A cell starting "=" is a formula of ours, and an apostrophe in
 * front of = + - or @ comes off again, so a file from `sheetToCsv` comes back
 * as it was.
 */
export function sheetFromCsv(text: string): SheetSeed {
    const [titles = [], ...body] = readRecords(text);
    const records = body.filter((record) => record.some((field) => field.trim() !== ''));
    const width = records.reduce((most, record) => Math.max(most, record.length), titles.length);
    const kept = records.slice(0, MAX_SHEET_ROWS);

    const columns: Omit<SheetColumn, 'id'>[] = [];
    const reads: ((text: string) => SheetValue)[] = [];
    for (let i = 0; i < Math.min(width, MAX_SHEET_COLUMNS); i++) {
        const { type, choices, read } = guessColumn(kept.map((record) => (record[i] ?? '').trim()));
        columns.push({ title: unescapeFormulaText((titles[i] ?? '').trim()) || `Column ${i + 1}`, type, ...(choices && { choices }) });
        // Spaces around a number are noise; around text they are the text.
        reads.push(type === 'text' ? read : (field) => read(field.trim()));
    }

    const dropped = { rows: records.length - kept.length, columns: width - columns.length };
    return {
        columns,
        rows: kept.map((record) => reads.map((read, i) => (record[i]?.trim() ? read(record[i]!) : null))),
        ...((dropped.rows > 0 || dropped.columns > 0) && { dropped }),
    };
}

const quoted = (text: string): string => (/[",\r\n]/.test(text) || text.trim() !== text ? `"${text.replaceAll('"', '""')}"` : text);

/**
 * The sheet as CSV: formulas as their results, a view's own rows and order
 * when one is given. Text that a spreadsheet program would run as a formula
 * gets an apostrophe in front. The byte order mark is what makes Excel read
 * accents properly.
 */
export function sheetToCsv(snapshot: SheetSnapshot, view?: SheetView): string {
    const rowIds = view ? viewRows(snapshot, view) : snapshot.rowIds;
    const field = (rowId: string, colId: string): string => {
        const value = evaluate(snapshot, rowId, colId);
        return isSheetError(value) ? '#ERROR' : quoted(typeof value === 'string' ? escapeFormulaText(value) : valueText(value));
    };
    const lines = [
        snapshot.columns.map(({ title }) => quoted(escapeFormulaText(title))),
        ...rowIds.map((rowId) => snapshot.columns.map(({ id }) => field(rowId, id))),
    ];
    return BYTE_ORDER_MARK + lines.map((line) => `${line.join(',')}\r\n`).join('');
}
