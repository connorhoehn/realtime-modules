import type { DeckTheme } from '../DeckSpec';
import type { FontPair } from './scene';
import type { DeckGraphicName } from './graphics';
/** The bundled pairs. Each office family has an open family with identical advance widths. */
export declare const FONT_PAIRS: {
    readonly calibri: {
        readonly office: "Calibri";
        readonly embedded: "Carlito";
    };
    readonly arial: {
        readonly office: "Arial";
        readonly embedded: "Liberation Sans";
    };
    /** A serif for headlines: PowerPoint names Georgia; Gelasio has its advance widths. */
    readonly georgia: {
        readonly office: "Georgia";
        readonly embedded: "Gelasio";
    };
};
export type DeckTypeRole = 'display' | 'title' | 'subtitle' | 'body' | 'caption';
export type DeckFontWeight = 'regular' | 'bold';
/**
 * How a theme composes its slides from the same content. `bold`: colour fields,
 * gradient covers, filled cards and icon badges. `editorial`: a serif headline
 * face, split panels, outlined cards with a top rule. `minimal`: white space,
 * hairlines and large type, colour only as an accent.
 */
export type DeckStyle = 'bold' | 'editorial' | 'minimal' | 'playful' | 'corporate';
export declare const DECK_STYLES: readonly DeckStyle[];
/** The three compositions the layouts know; every style composes as one of them. */
export type DeckComposition = 'bold' | 'editorial' | 'minimal';
/** A decoration a style puts on its slides by default. */
export type DeckMotifDecoration = {
    graphic: DeckGraphicName;
    placement: 'corner' | 'background' | 'title';
} | 'none';
/**
 * What a style bundles: the composition, the type pairing and weights, the
 * effects (corner radius, gradients), the graphics motif and how strongly the
 * accent washes card fills.
 */
export interface DeckStylePreset {
    label: string;
    composition: DeckComposition;
    /** The body pair; absent keeps the theme's. */
    font?: FontPair;
    /** The headline pair; absent sets headlines in the body pair. */
    headingFont?: FontPair;
    cornerRadius: (theme: DeckThemeSpec) => number;
    titleWeight: DeckFontWeight;
    displayWeight: DeckFontWeight;
    numberWeight: DeckFontWeight;
    /** Covers and accent cards in a two-stop gradient (else flat accent). */
    gradients: boolean;
    /** Soft rings on the accent field of covers and dividers. */
    fieldOrnaments: boolean;
    /** How far card fills move from the accent toward the background (0 to 1; higher is paler). */
    tint: number;
    /** Default decorations: covers (title, section, closing) and content slides. */
    motif: {
        cover: DeckMotifDecoration;
        content: DeckMotifDecoration;
    };
}
export type DeckLogoPlacement = 'top-left' | 'top-right' | 'footer-left' | 'footer-right';
export interface DeckThemeColors {
    /** Slide background. */
    background: string;
    /** Panels and cards: the quote block, the image frame, table headers. */
    surface: string;
    /** Titles and body text. */
    text: string;
    /** Secondary text: subtitles, captions, labels, the footer. */
    muted: string;
    /** The accent rule, the eyebrow, links, key figures and the first chart series. */
    accent: string;
    /** Text drawn on an accent fill (the agenda's current marker). */
    accentInk: string;
    /** Chart grid lines and table rules. */
    rule: string;
    /** Chart series, six to eight, accent first by convention. */
    series: string[];
}
export interface DeckTypeStyle {
    /** Point size. */
    size: number;
    weight: DeckFontWeight;
}
export interface DeckThemeSpec {
    /** A stable id (letters, digits, '_' and '-'); what a deck's `{ ref }` names. */
    id: string;
    /** A human name for pickers. */
    name: string;
    colors: DeckThemeColors;
    /**
     * The type scale. `display` is the cover title's first size and `title` the
     * content title's; the title steps are derived from the two (see `titleSteps`).
     */
    typeScale: Record<DeckTypeRole, DeckTypeStyle> & {
        /** Hero numbers (key figures, big number, KPIs); default 72 pt bold. */
        number?: DeckTypeStyle;
    };
    /** One of the pairs in `FONT_PAIRS`. */
    font: FontPair;
    /** The pair for display and title text (default `font`); one of `FONT_PAIRS`. */
    headingFont?: FontPair;
    /** The composition style (default `bold`). */
    style?: DeckStyle;
    /** The page grid in points: outer margin and the gutter between columns and cards (default 48 and 24). */
    grid?: {
        margin: number;
        gutter: number;
    };
    /** A logo by asset id; laid out as an `image` element, no bytes fetched. */
    logo?: {
        assetId: string;
        placement: DeckLogoPlacement;
    };
    /** Height of the accent rule under the title, in points. */
    ruleWeight: number;
    /** Corner radius of panels and cards, in points (0 = square). */
    cornerRadius: number;
    footer: {
        deckTitle: boolean;
        pageNumbers: boolean;
    };
}
export declare const DEFAULT_GRID: {
    readonly margin: 48;
    readonly gutter: 24;
};
/** Hero number style when a theme does not set one. */
export declare const DEFAULT_NUMBER_STYLE: DeckTypeStyle;
/**
 * The same theme composed in another style: the colours, logo and footer stay;
 * the style sets the headline face, the corner radius and the title weight.
 * `editorial` sets headlines in the Georgia/Gelasio pair, so the fonts handed to
 * layout and the painters must include Gelasio (`loadBundledFonts` does).
 */
export declare const DECK_STYLE_PRESETS: Readonly<Record<DeckStyle, DeckStylePreset>>;
/** The composition a theme's style lays out as. */
export declare function styleComposition(style: DeckStyle | undefined): DeckComposition;
/**
 * The same theme composed in another style: the colours, logo and footer stay;
 * the style's preset sets the type pairing, the weights, the corner radius,
 * and (through the layouts) the effects and the graphics motif. `editorial`
 * sets headlines in the Georgia/Gelasio pair and `corporate` in Arial/Liberation
 * Sans, so the fonts handed to layout and the painters must include them
 * (`loadBundledFonts` does).
 */
export declare function styledTheme(theme: DeckThemeSpec, style: DeckStyle): DeckThemeSpec;
/** `product`: today's palette; the rule colour is the muted colour at 25% over the background, as before. */
export declare const PRODUCT_THEME: DeckThemeSpec;
/** `engineering`: laid out in the Arial pair until a metric-compatible monospace is bundled. */
export declare const ENGINEERING_THEME: DeckThemeSpec;
export declare const PLAIN_THEME: DeckThemeSpec;
export declare const BUILTIN_THEMES: Readonly<Record<DeckTheme, DeckThemeSpec>>;
/** A deep copy of a built-in theme (default `product`). */
export declare function builtinTheme(name?: DeckTheme): DeckThemeSpec;
/**
 * The title size steps per kind of slide, derived from the type scale: the
 * cover runs from `display` down by 4 to `title`, a section from halfway
 * between them down by 2, a content slide `title`, -2, -4. The built-in scale
 * gives today's steps: 40/36/32/28, 34/32/30/28, 28/26/24.
 */
export declare function titleSteps(scale: Record<DeckTypeRole, DeckTypeStyle>): {
    title: number[];
    section: number[];
    content: number[];
};
export declare const HEX_COLOR: RegExp;
/** WCAG relative luminance of a `#RRGGBB` colour, 0 (black) to 1 (white). */
export declare function relativeLuminance(hex: string): number;
/** WCAG contrast ratio of two `#RRGGBB` colours, 1 to 21. */
export declare function contrastRatio(a: string, b: string): number;
/** 3:1 when every role a colour pair sets is display or title; 4.5:1 as soon as one is body-sized. */
export declare function requiredContrast(roles: readonly DeckTypeRole[]): number;
type ColorRole = Exclude<keyof DeckThemeColors, 'series'>;
/**
 * Which colour sets text on which, and in what roles. The accent sets the
 * eyebrow and links at caption size as well as key figures at display size, so
 * it is held to the body ratio; `muted` on `surface` sets no text the layouts
 * draw, so it is not checked.
 */
export declare const CONTRAST_PAIRS: ReadonlyArray<{
    fg: ColorRole;
    bg: ColorRole;
    roles: readonly DeckTypeRole[];
}>;
export declare const THEME_ID_PATTERN: RegExp;
export declare const MIN_SERIES_COLORS = 6;
export declare const MAX_SERIES_COLORS = 8;
/** Sane point-size bounds per type role. */
export declare const TYPE_SIZE_BOUNDS: Readonly<Record<DeckTypeRole, readonly [number, number]>>;
/** Bounds for the optional hero-number size. */
export declare const NUMBER_SIZE_BOUNDS: readonly [36, 120];
/** Bounds for the grid margin and gutter, in points. */
export declare const GRID_BOUNDS: {
    readonly margin: readonly [24, 96];
    readonly gutter: readonly [8, 48];
};
export declare const MAX_RULE_WEIGHT = 12;
export declare const MAX_CORNER_RADIUS = 24;
/**
 * Checks a theme and returns every problem it found (empty when it is usable),
 * in the deck validator's style: `theme.colors.accent: ...`.
 */
export declare function validateDeckTheme(input: unknown): string[];
/** Validate or throw, listing every problem. */
export declare function assertDeckTheme(input: unknown): DeckThemeSpec;
/**
 * The token values the generator reads, as plain data: either the flat preset
 * shape (`primary`, `textPrimary`, `background`, `radiusMd: '6px'`, ...) or
 * `{ colors: {...}, borderRadius: { md: 6 } }`. The engine never imports the
 * design-system package; the caller passes its exported values.
 */
export type DeckTokenInput = Record<string, unknown>;
export interface DeckBrand {
    /** The brand's accent; replaces the tokens' primary. */
    accent: string;
    /** Text on the accent; defaults to the tokens' inverse text colour. */
    accentInk?: string;
    logoAssetId?: string;
    /** The composition style (default `bold`); `editorial` also sets the Georgia/Gelasio headline pair. */
    style?: DeckStyle;
}
export interface DeckThemeFromTokens {
    theme: DeckThemeSpec;
    /** Every colour the generator had to change or fill in, and why. */
    adjustments: string[];
}
/** The fixed step a failing colour moves toward black or white, as a share of the distance. */
export declare const CONTRAST_STEP = 0.05;
/** `#rgb` or `#rrggbb` (any case) as `#RRGGBB`; anything else (rgba(), var(--x)) is undefined. */
export declare function normalizeHex(value: unknown): string | undefined;
/**
 * Moves `color` toward black (on a light `against`) or white (on a dark one)
 * in fixed steps until it reaches `need`; returns the colour and the steps taken.
 */
export declare function adjustForContrast(color: string, against: string, need: number): {
    color: string;
    steps: number;
};
/**
 * A deck theme from design tokens and an optional brand. Pure. Colours a token
 * set lacks come from the `product` theme; a colour that fails its contrast
 * rule is moved toward black or white in `CONTRAST_STEP` steps until it
 * passes. Both are listed in `adjustments`. The result passes `validateDeckTheme`.
 */
export declare function deckThemeFromTokens(tokens: DeckTokenInput, brand?: DeckBrand): DeckThemeFromTokens;
export {};
//# sourceMappingURL=themes.d.ts.map