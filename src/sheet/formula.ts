// realtime-modules/src/sheet/formula.ts
//
// Turns a formula into something that can be run: comparisons, then + and -,
// then * and /, then a sign, then a value, a column, a call or brackets. It
// only ever builds calls to the functions in this folder, so there is nothing
// in a formula that could run code.
//
// What a formula reads is known before it runs (`cells`, `columns`). That is
// what `calc.ts` uses to redo only the formulas a change reaches.

import { findFunction, type ArgumentKind, type ColumnEntries, type FormulaArgument, type FormulaResult } from './functions';
import { FormulaProblem, readTokens, type ColumnNames, type FormulaSymbol, type FormulaToken } from './formulaNames';
import type { SheetError, SheetValue } from './types';
import { compareValues, isSheetError, parseNumber, valueText, type Comparison } from './values';

/** Where a running formula gets its values: this row's cell, or everything in a column. */
export interface FormulaReads {
    cell(colId: string): FormulaResult;
    column(colId: string): ColumnEntries;
}

type Step = (reads: FormulaReads) => FormulaResult;

export interface Formula {
    run: Step;
    /** Columns read from the formula's own row. */
    cells: ReadonlySet<string>;
    /** Columns read whole. */
    columns: ReadonlySet<string>;
}

const MAX_DEPTH = 40;

function toNumber(value: SheetValue): number | SheetError {
    if (typeof value === 'string') return parseNumber(value) ?? { error: 'value', message: `"${value.slice(0, 40)}" is not a number.` };
    return Number(value);
}

const ARITHMETIC: Partial<Record<FormulaSymbol, (a: number, b: number) => FormulaResult>> = {
    '+': (a, b) => a + b,
    '-': (a, b) => a - b,
    '*': (a, b) => a * b,
    '/': (a, b) => (b === 0 ? { error: 'divide', message: 'This divides by zero.' } : a / b),
};
const COMPARISONS: ReadonlySet<string> = new Set<Comparison>(['=', '<>', '<', '<=', '>', '>=']);

function calculate(left: Step, right: Step, work: (a: number, b: number) => FormulaResult): Step {
    return (reads) => {
        const a = left(reads);
        if (isSheetError(a)) return a;
        const b = right(reads);
        if (isSheetError(b)) return b;
        const x = toNumber(a);
        if (typeof x !== 'number') return x;
        const y = toNumber(b);
        return typeof y !== 'number' ? y : work(x, y);
    };
}

function compare(left: Step, right: Step, op: Comparison): Step {
    return (reads) => {
        const a = left(reads);
        if (isSheetError(a)) return a;
        const b = right(reads);
        if (isSheetError(b)) return b;
        return compareValues(op, a, b) ?? { error: 'value', message: `"${valueText(a).slice(0, 40)}" and "${valueText(b).slice(0, 40)}" cannot be compared.` };
    };
}

class FormulaReader {
    readonly cells = new Set<string>();
    readonly columns = new Set<string>();
    private at = 0;
    private depth = 0;

    constructor(
        private readonly source: string,
        private readonly tokens: readonly FormulaToken[],
    ) {}

    read(): Step {
        if (this.tokens.length === 0) throw new FormulaProblem('syntax', 'The formula is empty.');
        const step = this.expression();
        if (this.at < this.tokens.length) throw this.unexpected();
        return step;
    }

    private symbol(offset = 0): FormulaSymbol | undefined {
        const token = this.tokens[this.at + offset];
        return token?.kind === 'symbol' ? token.symbol : undefined;
    }

    private expect(symbol: FormulaSymbol): void {
        if (this.symbol() !== symbol) throw this.unexpected(`"${symbol}"`);
        this.at++;
    }

    private unexpected(wanted?: string): FormulaProblem {
        const token = this.tokens[this.at];
        const found = token && this.source.slice(token.start, token.end);
        if (found === undefined) return new FormulaProblem('syntax', `The formula stops too early${wanted ? `: ${wanted} is missing` : ''}.`);
        return new FormulaProblem('syntax', wanted ? `The formula needs ${wanted} before "${found}".` : `"${found}" is not expected there.`);
    }

    private comparison(): Comparison | undefined {
        const symbol = this.symbol();
        if (symbol === undefined || !COMPARISONS.has(symbol)) return undefined;
        this.at++;
        return symbol as Comparison;
    }

    private expression(): Step {
        if (++this.depth > MAX_DEPTH) throw new FormulaProblem('syntax', 'The formula has too many brackets inside each other.');
        const left = this.sum();
        const op = this.comparison();
        const step = op ? compare(left, this.sum(), op) : left;
        this.depth--;
        return step;
    }

    private sum(): Step {
        return this.chain(['+', '-'], () => this.chain(['*', '/'], () => this.signed()));
    }

    /** One level of arithmetic, left to right. */
    private chain(symbols: FormulaSymbol[], operand: () => Step): Step {
        let step = operand();
        for (let symbol = this.symbol(); symbol && symbols.includes(symbol); symbol = this.symbol()) {
            this.at++;
            step = calculate(step, operand(), ARITHMETIC[symbol]!);
        }
        return step;
    }

    private signed(): Step {
        let negative = false;
        let sign = this.symbol();
        const hasSign = sign === '-' || sign === '+';
        for (; sign === '-' || sign === '+'; sign = this.symbol()) {
            if (sign === '-') negative = !negative;
            this.at++;
        }
        const value = this.value();
        return hasSign ? calculate(() => 0, value, negative ? (a, b) => a - b : (a, b) => a + b) : value;
    }

    private value(): Step {
        const token = this.tokens[this.at];
        if (!token) throw this.unexpected();
        if (token.kind === 'symbol') {
            if (token.symbol !== '(') throw this.unexpected();
            this.at++;
            const inner = this.expression();
            this.expect(')');
            return inner;
        }
        this.at++;
        if (token.kind === 'function') return this.call(token.name);
        if (token.kind === 'cell') {
            const colId = this.known(token);
            this.cells.add(colId);
            return (reads) => {
                const value = reads.cell(colId);
                return isSheetError(value) ? { error: 'value', message: `${token.name} has an error in this row.` } : value;
            };
        }
        if (token.kind === 'column') {
            this.known(token);
            throw new FormulaProblem('value', `${token.name} is a whole column here. Write [${token.name}] for this row's cell.`);
        }
        return () => token.value;
    }

    private known(token: { colId?: string; name: string }): string {
        if (token.colId === undefined) throw new FormulaProblem('name', `There is no column called "${token.name}".`);
        return token.colId;
    }

    private call(name: string): Step {
        const { usage, takes, repeats, optional = 0, run } = findFunction(name)!;
        this.expect('(');
        const args: ((reads: FormulaReads) => FormulaArgument)[] = [];
        while (this.symbol() !== ')') {
            if (args.length > 0 && this.symbol() !== ',') throw this.unexpected('")"');
            if (args.length > 0) this.at++;
            args.push(this.argument(takes[Math.min(args.length, takes.length - 1)]!, usage));
        }
        this.expect(')');
        if (args.length < takes.length - optional || (!repeats && args.length > takes.length)) {
            throw new FormulaProblem('syntax', `${name} is written ${usage}.`);
        }
        return (reads) => run(args.map((arg) => arg(reads)));
    }

    private argument(kind: ArgumentKind, usage: string): (reads: FormulaReads) => FormulaArgument {
        const token = this.tokens[this.at];
        const alone = !this.tokens[this.at + 1] || this.symbol(1) === ',' || this.symbol(1) === ')';
        if (token?.kind === 'column' && alone && (kind === 'column' || kind === 'either')) {
            const colId = this.known(token);
            this.columns.add(colId);
            this.at++;
            return (reads) => ({ column: reads.column(colId), value: () => null });
        }
        if (kind === 'column') throw new FormulaProblem('syntax', `The first thing in the brackets has to be a column: ${usage}.`);
        const op = kind === 'condition' ? this.comparison() : undefined;
        const step = this.expression();
        return (reads) => ({ op, value: () => step(reads) });
    }
}

/** 0.1 + 0.2 is 0.3 on a sheet: fifteen digits, as other spreadsheets keep. */
function finish(value: FormulaResult): FormulaResult {
    if (typeof value !== 'number') return value;
    return Number.isFinite(value) ? Number(value.toPrecision(15)) : { error: 'value', message: 'The result is too large.' };
}

export const isReadable = (formula: Formula | SheetError): formula is Formula => 'run' in formula;

export function compileFormula(source: string, names: ColumnNames): Formula | SheetError {
    try {
        const reader = new FormulaReader(source, readTokens(source, names));
        const step = reader.read();
        return { run: (reads) => finish(step(reads)), cells: reader.cells, columns: reader.columns };
    } catch (problem) {
        if (problem instanceof FormulaProblem) return problem.problem;
        throw problem;
    }
}
