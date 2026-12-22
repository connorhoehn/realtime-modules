import { firstKeys, inOrder, keysBetween, reorder } from '../../src/sheet/rowOrder';

const ascending = (keys: string[]) => keys.every((key, i) => i === 0 || keys[i - 1]! < key);

describe('keysBetween', () => {
    it('gives ascending keys strictly between any two neighbours', () => {
        let keys = firstKeys(3);
        // A few thousand inserts at places picked by a fixed sequence, blocks of 1 to 70.
        for (let i = 0, seed = 7; i < 2_000; i++) {
            seed = (seed * 48_271) % 2_147_483_647;
            const at = seed % (keys.length + 1);
            const made = keysBetween(keys[at - 1], keys[at], 1 + (i % 70 === 0 ? 69 : 0));
            keys = [...keys.slice(0, at), ...made, ...keys.slice(at)];
        }
        expect(ascending(keys)).toBe(true);
        expect(new Set(keys).size).toBe(keys.length);
    });

    it('does not lengthen when rows are added at the end or the start', () => {
        let last = firstKeys(1)[0]!;
        let first = last;
        for (let i = 0; i < 5_000; i++) {
            last = keysBetween(last, undefined, 1)[0]!;
            first = keysBetween(undefined, first, 1)[0]!;
        }
        expect(last.length).toBeLessThanOrEqual(8);
        expect(first.length).toBeLessThanOrEqual(8);
    });

    it('lengthens slowly when rows are added one by one above the same row, as above a total', () => {
        const [, total] = firstKeys(2);
        let above = firstKeys(2)[0]!;
        const keys = [above];
        for (let i = 0; i < 1_000; i++) keys.push((above = keysBetween(above, total, 1)[0]!));
        expect(ascending([...keys, total!])).toBe(true);
        expect(above.length).toBeLessThan(60);
    });

    it('has room beside a key and its own continuation, and never fails on equal keys', () => {
        const [between] = keysBetween('V0001', 'V00011', 1);
        expect('V0001' < between! && between! < 'V00011').toBe(true);
        expect(keysBetween('V0001', 'V0001', 1)[0]! > 'V0001').toBe(true);
    });

    it('numbers a block of 5,000', () => {
        const keys = keysBetween(undefined, undefined, 5_000);
        expect(ascending(keys)).toBe(true);
        expect(new Set(keys).size).toBe(5_000);
    });
});

describe('reorder', () => {
    const places = new Map(firstKeys(5).map((key, i) => ['abcde'[i]!, key]));
    const after = (wanted: string[]) => inOrder(new Map([...places, ...reorder(places, wanted)])).join('');

    it('puts the listed rows in order and leaves the others in place', () => {
        expect(after(['e', 'd', 'c', 'b', 'a'])).toBe('edcba');
        expect(after(['e', 'a'])).toBe('ebcda');
    });

    it('passes over ids it does not know and ids given twice', () => {
        expect(after(['c', 'x', 'a', 'c', 'b'])).toBe('cabde');
    });

    it('can order rows whose keys have become equal', () => {
        const equal = new Map([['a', 'V0001'], ['b', 'V0001'], ['c', 'V0011']]);
        expect(inOrder(reorder(equal, ['c', 'b', 'a']))).toEqual(['c', 'b', 'a']);
    });
});
