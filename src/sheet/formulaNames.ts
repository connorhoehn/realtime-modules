// realtime-modules/src/sheet/formulaNames.ts
//
// Reads a formula's text into tokens, and swaps the column names in it.
//
// A formula is written with column titles and kept in the document with column
// ids: "=SUM(Headcount)" is stored as "=SUM({c3})" and shown again under
// whatever title the column has now. That is why renaming a column cannot
// break a formula, even one that somebody else is typing at the same moment.

import { findFunction } from './functions';
import type { SheetColumn, SheetError, SheetErrorCode } from './types';
import type { Comparison } from './values';

/** Raised while reading a formula and turned into a `SheetError` by `compileFormula`; it never leaves this folder. */
export class FormulaProblem extends Error {
    readonly problem: SheetError;

    constructor(error: SheetErrorCode, message: string) {
        super(message);
        this.problem = { error, message };
    }
}

export type FormulaSymbol = '+' | '-' | '*' | '/' | '(' | ')' | ',' | Comparison;

/** No `colId`: there is no such column. */
interface NamedColumn {
    colId?: string;
    name: string;
}

export type FormulaToken = { start: number; end: number } & (
    | { kind: 'number'; value: number }
    | { kind: 'text'; value: string }
    | { kind: 'check'; value: boolean }
    | { kind: 'symbol'; symbol: FormulaSymbol }
    | { kind: 'function'; name: string }
    /** Every entry of a column: Headcount, as in SUM(Headcount). */
    | ({ kind: 'column' } & NamedColumn)
    /** This row's cell: [Headcount]. */
    | ({ kind: 'cell' } & NamedColumn)
);

const MAX_FORMULA_LENGTH = 1_000;

const WORD = '[\\p{L}_][\\p{L}\\p{N}_]*(?: +[\\p{L}\\p{N}_]+)*';
const PLAIN_TITLE = new RegExp(`^${WORD}$`, 'u');
const WORD_CHARACTER = /[\p{L}\p{N}_]/u;

const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
const TEXT = /"((?:[^"]|"")*)"/y;
const SYMBOL = /<>|<=|>=|[-+*/(),=<>]/y;
const STORED_COLUMN = /\{([\w-]+)\}/y;
const STORED_CELL = /\[\{([\w-]+)\}\]/y;
const QUOTED_COLUMN = /'((?:[^']|'')+)'/y;
const BRACKETED_CELL = /\[((?:[^\]]|\]\])+)\]/y;
const CALL = /([A-Za-z]+)\s*\(/y;
const CHECK = /(true|false)(?![\p{L}\p{N}_])/iuy;
const BARE_NAME = new RegExp(WORD, 'uy');

/** The columns a formula can name, looked up by title and by id. */
export class ColumnNames {
    private readonly byTitle = new Map<string, string>();
    private readonly titles = new Map<string, string>();
    /** Longest first, so "Team size" is not read as "Team". */
    private readonly longestFirst: string[];

    /** `retired`: deleted columns, which a formula still shows by title but no longer finds. */
    constructor(columns: readonly Pick<SheetColumn, 'id' | 'title'>[], retired: readonly Pick<SheetColumn, 'id' | 'title'>[] = []) {
        for (const { id, title } of retired) this.titles.set(id, title);
        for (const { id, title } of columns) {
            this.titles.set(id, title);
            if (!this.byTitle.has(title.toLowerCase())) this.byTitle.set(title.toLowerCase(), id);
        }
        this.longestFirst = columns.map((column) => column.title).sort((a, b) => b.length - a.length);
    }

    find(title: string): string | undefined {
        return this.byTitle.get(title.trim().toLowerCase());
    }

    title(colId: string): string | undefined {
        return this.titles.get(colId);
    }

    /** The longest title written out at this place, the way somebody types SUM(Cost (USD)). */
    titleAt(source: string, at: number): string | undefined {
        return this.longestFirst.find((title) => {
            const end = at + title.length;
            if (source.slice(at, end).toLowerCase() !== title.toLowerCase()) return false;
            return !WORD_CHARACTER.test(title.at(-1)!) || !WORD_CHARACTER.test(source.charAt(end));
        });
    }

    /** The title as a formula names a whole column: in quotes when it could be read as something else. */
    written(title: string): string {
        const lower = title.toLowerCase();
        const plain =
            PLAIN_TITLE.test(title) &&
            lower !== 'true' &&
            lower !== 'false' &&
            // With a column "Cost - net" beside it, Cost - net would be read as that column.
            !this.longestFirst.some((other) => other.toLowerCase().startsWith(lower) && /^\s*[^\p{L}\p{N}_\s]/u.test(other.slice(title.length)));
        return plain ? title : `'${title.replaceAll("'", "''")}'`;
    }
}

export function readTokens(source: string, names: ColumnNames): FormulaToken[] {
    if (source.length > MAX_FORMULA_LENGTH) throw new FormulaProblem('syntax', `A formula can be at most ${MAX_FORMULA_LENGTH.toLocaleString('en')} characters.`);
    const tokens: FormulaToken[] = [];
    let at = source.startsWith('=') ? 1 : 0;

    const match = (pattern: RegExp): RegExpExecArray | null => {
        pattern.lastIndex = at;
        return pattern.exec(source);
    };
    const named = (kind: 'column' | 'cell', title: string, length: number): FormulaToken => ({
        kind, name: title.trim(), colId: names.find(title), start: at, end: at + length,
    });
    const stored = (kind: 'column' | 'cell', id: string, length: number): FormulaToken => ({
        kind, name: names.title(id) ?? id, colId: names.title(id) === undefined ? undefined : id, start: at, end: at + length,
    });

    const next = (): FormulaToken => {
        const start = at;
        let m: RegExpExecArray | null;
        if ((m = match(NUMBER))) return { kind: 'number', value: Number(m[0]), start, end: start + m[0].length };
        if ((m = match(TEXT))) return { kind: 'text', value: m[1]!.replaceAll('""', '"'), start, end: start + m[0].length };
        if ((m = match(STORED_COLUMN))) return stored('column', m[1]!, m[0].length);
        if ((m = match(STORED_CELL))) return stored('cell', m[1]!, m[0].length);
        if ((m = match(QUOTED_COLUMN))) return named('column', m[1]!.replaceAll("''", "'"), m[0].length);
        if ((m = match(BRACKETED_CELL))) return named('cell', m[1]!.replaceAll(']]', ']'), m[0].length);
        if ((m = match(BARE_NAME))) {
            // "Team size" is a missing column, not the column "Team" and a stray word.
            const known = names.titleAt(source, start);
            const title = known && known.length >= m[0].length ? known : undefined;
            const call = match(CALL);
            // A column called "Max (kg)" is longer than the MAX it starts with; one called "Max" is not.
            if (call && !(title && title.length > call[1]!.length)) {
                const name = call[1]!.toUpperCase();
                if (!findFunction(name)) throw new FormulaProblem('name', `There is no function called ${name}.`);
                return { kind: 'function', name, start, end: start + call[1]!.length };
            }
            if (title) return named('column', title, title.length);
            const check = match(CHECK);
            if (check) return { kind: 'check', value: check[1]!.toLowerCase() === 'true', start, end: start + check[0].length };
            return named('column', m[0], m[0].length);
        }
        if ((m = match(SYMBOL))) return { kind: 'symbol', symbol: m[0] as FormulaSymbol, start, end: start + m[0].length };
        if (source[start] === '"') throw new FormulaProblem('syntax', 'A piece of text is missing its closing quote.');
        if (source[start] === '[') throw new FormulaProblem('syntax', 'A column name is missing its closing bracket.');
        throw new FormulaProblem('syntax', `The formula has a "${String.fromCodePoint(source.codePointAt(start)!)}" that cannot be read.`);
    };

    for (;;) {
        while (/\s/.test(source.charAt(at))) at++;
        if (at >= source.length) return tokens;
        const token = next();
        tokens.push(token);
        at = token.end;
    }
}

type NameToken = Extract<FormulaToken, { kind: 'column' | 'cell' }>;

/** A formula nobody can read is kept exactly as typed. */
function replaceNames(source: string, names: ColumnNames, write: (token: NameToken) => string): string {
    let tokens: FormulaToken[];
    try {
        tokens = readTokens(source, names);
    } catch (problem) {
        if (problem instanceof FormulaProblem) return source;
        throw problem;
    }
    let out = '';
    let copied = 0;
    for (const token of tokens) {
        if ((token.kind !== 'column' && token.kind !== 'cell') || token.colId === undefined) continue;
        out += source.slice(copied, token.start) + write(token);
        copied = token.end;
    }
    return out + source.slice(copied);
}

/** As typed, to as kept: titles become ids. A name no column has stays a name. */
export const storeFormula = (source: string, names: ColumnNames): string =>
    replaceNames(source, names, ({ kind, colId }) => (kind === 'cell' ? `[{${colId}}]` : `{${colId}}`));

/** As kept, to as shown. */
export const showFormula = (stored: string, names: ColumnNames): string =>
    replaceNames(stored, names, ({ kind, name }) => (kind === 'cell' ? `[${name.replaceAll(']', ']]')}]` : names.written(name)));
