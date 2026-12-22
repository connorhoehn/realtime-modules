import type { PlainSlide, DeckSource, DeckSpec, SlideLayout } from '../DeckSpec';
import type { Measurer } from './metrics';
import type { Frame, LayoutFinding, RectElement, SceneElement, TextElement } from './scene';
import { type LayoutTheme } from './rules';
import { type DeckThemeSpec } from './themes';
import { type FitContext } from './text';
export interface LayoutOptions {
    /** A link target for a source on the Sources slide (no link when omitted or when it returns undefined). */
    sourceLink?: (source: DeckSource) => string | undefined;
    /**
     * When the generated Sources pages are added. `always` (the default) ends every
     * deck on them. `unless-own` leaves them out when the deck has its own slide with
     * id `sources` whose body or speaker notes name, by title, every source the other
     * slides cite; page numbers then count only the deck's slides. When that slide
     * misses a source, the pages are added.
     */
    sourcesPages?: 'always' | 'unless-own';
    /** With `unless-own`: a source the deck's own Sources slide need not name (an example or placeholder, say). */
    optionalSource?: (source: DeckSource) => boolean;
}
export interface LayoutContext extends FitContext {
    m: Measurer;
    /** The palette, derived from `deckTheme` by `layoutThemeOf`. */
    theme: LayoutTheme;
    /** The whole theme: type scale, rule weight, corner radius, logo, footer. */
    deckTheme: DeckThemeSpec;
    spec: DeckSpec;
    options: LayoutOptions;
    findings: LayoutFinding[];
    /** Set by a layout that paints its own field: the scene background. */
    background?: string;
    /** Set by a layout whose footer sits on a fill: the footer text colour. */
    footerColor?: string;
    /** Set by a layout whose footer runs in one column: its x and width. */
    footerFrame?: {
        x: number;
        w: number;
    };
}
/** The generated closing slide, as a slide with its own layout name. */
export interface SourcesSlide {
    id: string;
    layout: 'sources';
    title: string;
    eyebrow: string;
    sources: DeckSource[];
    /** Smaller type and tighter rows, so a list a few rows past one page still fits it. */
    dense?: boolean;
}
export type LayoutFn<S> = (ctx: LayoutContext, slide: S) => SceneElement[];
/** A panel or card: square unless the theme rounds its corners. */
export declare function panel(ctx: LayoutContext, f: Frame, fill: string | null, stroke?: RectElement['stroke']): RectElement;
export type TitleKind = 'title' | 'section' | 'content';
/** Eyebrow, title and accent rule: the master's furniture. */
export declare function furniture(ctx: LayoutContext, slide: {
    eyebrow?: string;
    title: string;
}, kind: TitleKind): {
    title: TextElement;
    elements: SceneElement[];
};
/** The 0.152 layouts (plain furniture, no style), kept for reference; `layoutDeck` uses `RICH_LAYOUTS`. */
export declare const PLAIN_LAYOUTS: Partial<Record<SlideLayout, LayoutFn<PlainSlide>>>;
/** Inner geometry of the new layouts, in points, shared with `slideCapacity`. */
export declare const NEW_LAYOUT_GEOMETRY: {
    readonly figureGap: 24;
    readonly figureTop: 18;
    readonly figureLabelLines: 3;
    readonly labelPitch: 1.3;
    readonly comparisonHeadPitch: 1.3;
    readonly comparisonHeadGap: 14;
    readonly verdictLines: 2;
    readonly verdictGap: 20;
    readonly timelineDotRadius: 7;
    readonly timelineGap: 16;
    readonly timelineLabelLines: 3;
    readonly agendaRow: 52;
    readonly agendaMarker: 15;
    readonly agendaTextX: 48;
    readonly closingLineLines: 2;
    readonly closingGap: 24;
};
export declare const NEW_LAYOUTS: Record<'key-figures' | 'table' | 'comparison' | 'timeline' | 'agenda' | 'closing', LayoutFn<PlainSlide>>;
/** The Sources slide: the deck saying, on the record, what it stands on. */
export declare const layoutSources: LayoutFn<SourcesSlide>;
/** The logo frame for a placement: a small box above the eyebrow, or at one end of the footer row. */
export declare const LOGO_SIZE: {
    readonly w: 88;
    readonly h: number;
};
export declare function logoFrame(placement: NonNullable<DeckThemeSpec['logo']>['placement']): Frame;
/** The footer text a theme asks for: title, page numbers, both or neither (undefined). */
export declare function footerLine(theme: DeckThemeSpec, deckTitle: string, position: number, total: number): string | undefined;
/** The logo (when the theme has one) and the footer, which is always last when present. */
export declare function footerElements(ctx: LayoutContext, text: string | undefined): SceneElement[];
/** The footer every slide carries. */
export declare function footer(ctx: LayoutContext, text: string, region?: Frame): TextElement;
//# sourceMappingURL=layouts.d.ts.map