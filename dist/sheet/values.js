"use strict";
// realtime-modules/src/sheet/values.ts
//
// How a value is read, shown and compared. The document keeps what was typed;
// the column's type decides how it reads. Changing a type therefore writes no
// cells, and cannot overwrite an edit somebody makes at the same moment.
Object.defineProperty(exports, "__esModule", { value: true });
exports.unescapeFormulaText = exports.escapeFormulaText = exports.READ_AS = exports.parseCheck = void 0;
exports.isSheetError = isSheetError;
exports.parseNumber = parseNumber;
exports.isoDate = isoDate;
exports.parseDate = parseDate;
exports.valueText = valueText;
exports.readInput = readInput;
exports.compareValues = compareValues;
exports.sortValues = sortValues;
function isSheetError(value) {
    return typeof value === 'object' && value !== null;
}
/** "1,200", "-3.5", "2e6": the whole text is a number, or it is not one. */
function parseNumber(text) {
    const trimmed = text.trim();
    const plain = /^[-+]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(trimmed) ? trimmed.replaceAll(',', '') : trimmed;
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(plain))
        return undefined;
    const value = Number(plain);
    return Number.isFinite(value) ? value : undefined;
}
/** `YYYY-MM-DD` for a day that exists. */
function isoDate(year, month, day) {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
        return undefined;
    return date.toISOString().slice(0, 10);
}
/** Reads `2026-3-4` as `2026-03-04`. "3/4/2026" is not read: it is two different days in two countries. */
function parseDate(text) {
    const m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(text);
    return m ? isoDate(Number(m[1]), Number(m[2]), Number(m[3])) : undefined;
}
const CHECK_WORDS = new Map([
    ['true', true], ['yes', true], ['false', false], ['no', false],
]);
const parseCheck = (text) => CHECK_WORDS.get(text.trim().toLowerCase());
exports.parseCheck = parseCheck;
/** A value as plain text: what a search looks through and a CSV holds. */
function valueText(value) {
    if (value === null)
        return '';
    return typeof value === 'boolean' ? String(value).toUpperCase() : String(value);
}
const asText = (value) => (value === null ? null : valueText(value));
const fromText = (parse) => (value) => typeof value === 'string' ? parse(value) ?? value : value;
/** What a cell reads as in a column of each type. Text a type cannot read stays as it was typed. */
exports.READ_AS = {
    text: asText,
    choice: asText,
    number: fromText(parseNumber),
    date: fromText(parseDate),
    check: fromText(exports.parseCheck),
};
/** The characters a spreadsheet program takes as the start of a formula. */
const FORMULA_START = '[=+\\-@\\t\\r]';
const ESCAPED_TEXT = new RegExp(`^'(?=${FORMULA_START})`);
const LOOKS_LIKE_FORMULA = new RegExp(`^${FORMULA_START}`);
/** What somebody typed, sorted into a formula or a value. `undefined` empties the cell. */
function readInput(value) {
    if (value === null || value === '' || (typeof value === 'number' && !Number.isFinite(value)))
        return undefined;
    if (typeof value !== 'string')
        return { v: value };
    if (value.length > 1 && value.startsWith('='))
        return { f: value };
    return { v: (0, exports.unescapeFormulaText)(value) };
}
/** Text made safe to open in a spreadsheet program, with an apostrophe in front. A number, "-5" included, needs none. */
const escapeFormulaText = (text) => LOOKS_LIKE_FORMULA.test(text) && parseNumber(text) === undefined ? `'${text}` : text;
exports.escapeFormulaText = escapeFormulaText;
const unescapeFormulaText = (text) => text.replace(ESCAPED_TEXT, '');
exports.unescapeFormulaText = unescapeFormulaText;
const COMPARE = {
    '=': (order) => order === 0,
    '<>': (order) => order !== 0,
    '<': (order) => order < 0,
    '<=': (order) => order <= 0,
    '>': (order) => order > 0,
    '>=': (order) => order >= 0,
};
// A fixed locale: two people must not see a formula come out differently.
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'accent' });
/** Empty beside a number is 0, beside text is "". Text beside a number or a check is read as one. */
function alike(a, b) {
    if (typeof a === 'string' || typeof b === 'string') {
        if (typeof a !== 'number' && typeof a !== 'boolean' && typeof b !== 'number' && typeof b !== 'boolean')
            return [a ?? '', b ?? ''];
        const read = (value, other) => typeof value !== 'string' ? value : (typeof other === 'boolean' ? (0, exports.parseCheck)(value) : undefined) ?? parseNumber(value);
        const x = read(a, b);
        const y = read(b, a);
        return x === undefined || y === undefined ? undefined : [Number(x), Number(y)];
    }
    return [Number(a), Number(b)];
}
/** `undefined` when the two cannot be put in an order ("Ana" < 5). They can always be told apart. */
function compareValues(op, a, b) {
    const pair = alike(a, b);
    if (!pair)
        return op === '=' ? false : op === '<>' ? true : undefined;
    const [x, y] = pair;
    if (typeof x === 'number' || typeof y === 'number')
        return COMPARE[op](Number(x) - Number(y));
    // "01" and "1" sort side by side but are not the same text.
    const same = x.toLowerCase() === y.toLowerCase();
    if (op === '=' || op === '<>')
        return same === (op === '=');
    // "TBD" among numbers is not more than "5".
    if ((parseNumber(x) === undefined) !== (parseNumber(y) === undefined))
        return undefined;
    return COMPARE[op](same ? 0 : collator.compare(x, y));
}
/** Numbers before text before errors before empty cells. */
const sortRank = (value) => value === null ? 3 : isSheetError(value) ? 2 : typeof value === 'string' ? 1 : 0;
/** Sort order for one column. Empty cells and errors stay last in both directions. */
function sortValues(a, b, dir) {
    const rank = sortRank(a) - sortRank(b);
    if (rank !== 0)
        return sortRank(a) > 1 || sortRank(b) > 1 || dir === 'asc' ? rank : -rank;
    if (a === null || b === null || isSheetError(a) || isSheetError(b))
        return 0;
    const order = typeof a === 'string' && typeof b === 'string' ? collator.compare(a, b) : Number(a) - Number(b);
    return dir === 'asc' ? order : -order;
}
//# sourceMappingURL=values.js.map