import type { DeckChart } from '../DeckSpec';
import type { ChartElement, Frame, TableCell, TableElement } from './scene';
import { type LayoutTheme } from './rules';
import { type FitContext } from './text';
/** A value axis with at most five steps of 1, 2, 2.5 or 5 times a power of ten, always including zero. */
export declare function niceAxis(values: number[]): {
    min: number;
    max: number;
    step: number;
};
export declare function layoutChart(ctx: FitContext, theme: LayoutTheme, data: DeckChart, frame: Frame): ChartElement;
/** A table whose columns split `frame.w` by `shares`; row heights come from the wrapped cells. */
export declare function layoutTable(ctx: FitContext, theme: LayoutTheme, rows: TableCell[][], shares: number[], frame: Frame, headerFill: string): TableElement;
//# sourceMappingURL=chart.d.ts.map