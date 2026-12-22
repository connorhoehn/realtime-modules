import type { SheetError, SheetValue } from './types';
import { type Comparison } from './values';
export type FormulaResult = SheetValue | SheetError;
/** What a run of values adds up to. Text that is a number counts as one; empty cells, checks and other text do not count. */
interface Summary {
    numbers: number;
    sum: number;
    least: number;
    most: number;
    dates: number;
    first: string;
    last: string;
    problem?: SheetError;
}
/** Everything in one column that a column name reads, worked out once and shared by every formula that names it. */
export declare class ColumnEntries {
    private readonly title;
    private readonly values;
    private summary?;
    private readonly counts;
    constructor(title: string, values: readonly FormulaResult[]);
    summarise(): Summary;
    /** An empty cell counts only when empty is what was asked for. */
    count(op: Comparison, wanted: SheetValue): number;
}
export interface FormulaArgument {
    /** Set when the argument is a whole column. */
    column?: ColumnEntries;
    /** Set when a condition was written with its comparison, `> 5`. */
    op?: Comparison;
    value(): FormulaResult;
}
/** `either`: a whole column or a value. `condition`: a value, or a comparison to one. */
export type ArgumentKind = 'column' | 'value' | 'either' | 'condition';
export interface SheetFunction {
    /** How to call it, shown to somebody who called it wrongly. */
    usage: string;
    takes: ArgumentKind[];
    /** The last argument can be given any number of times. */
    repeats?: boolean;
    /** How many of the last arguments can be left out. */
    optional?: number;
    run(args: FormulaArgument[]): FormulaResult;
}
export declare const findFunction: (name: string) => SheetFunction | undefined;
export {};
//# sourceMappingURL=functions.d.ts.map