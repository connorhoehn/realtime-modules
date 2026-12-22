// realtime-modules/src/sheet/rowOrder.ts
//
// Order as a property. Each row (and column) carries a short text key and the
// order is the keys sorted, so two people inserting, deleting and sorting at
// once never touch a shared list. A list would have to be diffed and replayed,
// and a move in it (take out, put back) can lose or double a row.
//
// Keys are base-62 text compared character by character. A key never ends in
// the lowest digit: there would be no room left between "a" and "a0".

import { uint32 } from 'lib0/random';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = DIGITS.length;

/** Keys start with this many digits as one counting number, so adding rows at the end does not lengthen them. */
const HEAD_LENGTH = 4;
const HEAD_LIMIT = BASE ** HEAD_LENGTH;
const FIRST_HEAD = HEAD_LIMIT / 2;

const digitAt = (key: string, i: number): number => DIGITS.indexOf(key[i]!);

function writeNumber(value: number, length: number): string {
    let out = '';
    for (let i = 0, rest = value; i < length; i++, rest = Math.floor(rest / BASE)) out = DIGITS[rest % BASE] + out;
    return out;
}

const readHead = (key: string): number =>
    Array.from({ length: HEAD_LENGTH }, (_, i) => Math.max(0, digitAt(key, i))).reduce((sum, d) => sum * BASE + d, 0);

/** Every key ends in 1..z, never 0. */
const writeCounter = (value: number, length: number): string =>
    writeNumber(Math.floor(value / (BASE - 1)), length - 1) + DIGITS[(value % (BASE - 1)) + 1];

/** Text strictly after `after` and, with anything appended, strictly before `before`. */
function prefixBetween(after: string | undefined, before: string | undefined): string {
    if (before === undefined) {
        const head = after === undefined ? FIRST_HEAD : readHead(after) + 1;
        if (head < HEAD_LIMIT) return writeNumber(head, HEAD_LENGTH);
    } else if (after === undefined && readHead(before) > 0) {
        return writeNumber(readHead(before) - 1, HEAD_LENGTH);
    }
    const low = after ?? '';
    // Two equal keys leave no room, so the new one goes just after both.
    let high = before !== undefined && before > low ? before : undefined;
    let out = '';
    for (let i = 0; ; i++) {
        const from = i < low.length ? digitAt(low, i) : 0;
        const to = high !== undefined ? digitAt(high, i) : BASE;
        // One step past a neighbour, not halfway to the end: rows added one by
        // one above the same row then use a digit up in sixty steps, not six.
        const step = high === undefined && i < low.length ? 1 : Math.floor((to - from) / 2);
        if (to - from > 1) return out + DIGITS[from + step];
        out += DIGITS[from];
        if (to > from) high = undefined; // already before it; the rest is free
    }
}

/**
 * `count` ascending keys between two neighbours (`undefined`: the start or the
 * end). They share a prefix that is random per call, so when two people insert
 * at the same place each block stays together instead of shuffling into the
 * other.
 */
export function keysBetween(after: string | undefined, before: string | undefined, count: number): string[] {
    const block = prefixBetween(after, before) + writeNumber(uint32() % BASE ** 3, 3);
    let length = 1;
    while ((BASE - 1) * BASE ** (length - 1) < count) length++;
    return Array.from({ length: count }, (_, i) => block + writeCounter(i, length));
}

/** The keys of a list nobody has touched yet. The same every time, so the same seed gives the same document. */
export function firstKeys(count: number): string[] {
    return Array.from({ length: count }, (_, i) => writeNumber(FIRST_HEAD + i, HEAD_LENGTH) + DIGITS[1]);
}

/** Ids in key order. The id settles equal keys, so every copy of the document agrees. */
export function inOrder(keys: ReadonlyMap<string, string>): string[] {
    return [...keys]
        .sort(([aId, a], [bId, b]) => (a < b ? -1 : a > b ? 1 : aId < bId ? -1 : aId > bId ? 1 : 0))
        .map(([id]) => id);
}

/**
 * New keys that put `wanted` in that order. The listed rows share out the
 * places they already hold, so a row that is not listed (hidden by a filter,
 * or added by someone else at the same moment) stays where it is.
 */
export function reorder(keys: ReadonlyMap<string, string>, wanted: readonly string[]): Map<string, string> {
    const moving = new Set(wanted.filter((id) => keys.has(id)));
    const current = inOrder(keys);
    const places = current.map((id) => keys.get(id)!);
    // Equal keys (possible after an undo crosses another sort) cannot hold an
    // order, so everything is numbered afresh.
    if (places.some((key, i) => i > 0 && key === places[i - 1])) {
        const next = moving.values();
        const fresh = firstKeys(current.length);
        return new Map(current.map((id, i) => [moving.has(id) ? next.next().value! : id, fresh[i]!]));
    }
    const free = current.filter((id) => moving.has(id)).map((id) => keys.get(id)!);
    return new Map([...moving].map((id, i) => [id, free[i]!]));
}
