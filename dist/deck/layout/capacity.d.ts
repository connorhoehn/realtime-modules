import type { SlideLayout } from '../DeckSpec';
import { type FontMetrics } from './metrics';
import type { DeckThemeSpec } from './themes';
/** Ordinary English prose; its mean advance width per character stands in for "a character". */
export declare const CAPACITY_SAMPLE = "The review found that onboarding time for new teams fell after the platform consolidated its build pipelines, while incident volume stayed flat.";
export interface RegionCapacity {
    /** The region name, as layout findings name it (`figure n label` covers every figure). */
    region: string;
    width: number;
    height: number;
    /** Point size and line pitch of the text set there. */
    size: number;
    lineHeight: number;
    /** Lines of continuous text the region holds. */
    lines: number;
    /** Characters of ordinary prose per line (an estimate from `CAPACITY_SAMPLE`). */
    charsPerLine: number;
    /** For a list: how many one-line items fit, counting the gap between items. */
    items?: number;
}
export interface SlideCapacity {
    layout: SlideLayout;
    regions: RegionCapacity[];
}
/**
 * What fits in each text region of a layout under `theme`, for the worst case
 * the layout allows (four figures, six timeline steps, a comparison with a
 * verdict, a chart with a caption). `fonts` must cover the theme's embedded family.
 */
export declare function slideCapacity(layout: SlideLayout, theme: DeckThemeSpec, fonts: FontMetrics): SlideCapacity;
//# sourceMappingURL=capacity.d.ts.map