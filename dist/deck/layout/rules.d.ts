import type { DeckTheme, DeckThemeRef } from '../DeckSpec';
import { FONT_PAIRS, type DeckThemeSpec } from './themes';
import { type FontPair } from './scene';
export declare const MARGIN: number;
export declare const CONTENT_WIDTH: number;
/** The master's furniture and the body region, in points. */
export declare const GEOMETRY: {
    eyebrow: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
    title: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
    accent: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
    body: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
    footer: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
};
/** Fitting rules. Titles may shrink through their steps; body text never shrinks. */
export declare const RULES: {
    readonly titleSteps: {
        readonly title: readonly [40, 36, 32, 28];
        readonly section: readonly [34, 32, 30, 28];
        readonly content: readonly [28, 26, 24];
    };
    readonly titlePitch: 1.1;
    readonly titleMaxLines: 2;
    readonly bulletSize: 18;
    readonly bulletPitch: 1.4;
    readonly bulletGap: 10;
    readonly bulletIndent: 20;
    readonly bulletChar: "•";
    readonly eyebrowSize: 11;
    readonly eyebrowLetterSpacing: 1.6;
    readonly subtitleSize: 18;
    readonly quoteSize: 24;
    readonly quotePitch: 1.3;
    readonly attributionSize: 14;
    readonly imageAltSize: 16;
    readonly footerSize: 10;
    readonly chartFontSize: 11;
    readonly chartLineWidth: 3;
    readonly tableFontSize: 14;
    readonly tablePitch: 1.2;
    readonly tablePadding: 6;
    /** The chart caption band below a chart that has bullets. */
    readonly chartCaptionHeight: number;
    readonly columnGap: number;
    /** Inset of the quote and image text from their panel. */
    readonly panelInset: number;
    /** Standfirst region height on title and section slides. */
    readonly standfirstHeight: number;
};
/** What layout needs from a theme: the palette and a font pair. Derived from a `DeckThemeSpec` by `layoutThemeOf`. */
export interface LayoutTheme {
    name: DeckTheme;
    background: string;
    text: string;
    muted: string;
    accent: string;
    panel: string;
    /** Chart grid lines and table rules. */
    grid: string;
    series: string[];
    font: FontPair;
}
export { FONT_PAIRS };
/** `a` blended toward `b` by `t` (0 = a, 1 = b), as #RRGGBB. */
export declare function mixHex(a: string, b: string, t: number): string;
/** The one place a theme's colour roles become the palette layout draws with. */
export declare function layoutThemeOf(spec: DeckThemeSpec, name?: DeckTheme): LayoutTheme;
/**
 * The theme a `LayoutTheme` stands for: the built-in it names, with its
 * colours and font pair. Lets `layoutDeck` keep taking a `LayoutTheme`.
 */
export declare function themeSpecOf(theme: LayoutTheme): DeckThemeSpec;
/**
 * The layout theme for a built-in theme name (default `product`). A `{ ref }`
 * cannot be resolved here (the host resolves it and passes the theme object to
 * `layoutDeck`), so it gets `product`, as the old renderers do.
 */
export declare function layoutTheme(name?: DeckTheme | DeckThemeRef): LayoutTheme;
//# sourceMappingURL=rules.d.ts.map