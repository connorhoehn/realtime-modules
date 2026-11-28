import type { DeckChart } from '../DeckSpec';
import type { ChartElement, Frame, TableCell, TableElement } from './scene';
import { type LayoutTheme } from './rules';
import { type FitContext } from './text';
/**
 * A value axis with at most five steps of 1, 2, 2.5 or 5 times a power of ten.
 * It includes zero unless `zero` is false (then it is fitted to the values,
 * on steps of 1, 2 or 5 so a cut axis never labels 102.5).
 */
export declare function niceAxis(values: number[], o?: {
    zero?: boolean;
}): {
    min: number;
    max: number;
    step: number;
};
/**
 * Whether a chart's value axis starts at zero. Bars always do: a bar's length is
 * its value, so a cut axis misstates it. A line reads by its shape, so when
 * every value sits on one side of zero and their spread is under half the
 * largest magnitude, zero would flatten the line into a band; the axis is
 * fitted to the values instead (and the tick labels show where it starts).
 */
export declare function axisIncludesZero(kind: DeckChart['kind'], values: number[]): boolean;
export declare function layoutChart(ctx: FitContext, theme: LayoutTheme, data: DeckChart, frame: Frame): ChartElement;
/** A table whose columns split `frame.w` by `shares`; row heights come from the wrapped cells. */
/** Table options: zebra fill for alternate body rows, a heavier rule under the header, and type. */
export interface TableLook {
    zebra?: string | null;
    headerRule?: string | null;
    fontSize?: number;
    padding?: number;
}
export declare function layoutTable(ctx: FitContext, theme: LayoutTheme, rows: TableCell[][], shares: number[], frame: Frame, headerFill: string, look?: TableLook): TableElement;
//# sourceMappingURL=chart.d.ts.map