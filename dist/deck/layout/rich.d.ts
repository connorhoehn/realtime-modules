import type { PlainSlide } from '../DeckSpec';
import type { FontPair, FontStyle, Frame, SceneElement, TextElement } from './scene';
import { type DeckComposition, type DeckStyle, type DeckStylePreset, type DeckThemeColors, type DeckThemeSpec } from './themes';
import type { LayoutContext, LayoutFn, SourcesSlide } from './layouts';
/** Grid constants shared with `slideCapacity`, in points. */
export declare const RICH_LAYOUT_GEOMETRY: {
    readonly titleTop: 44;
    /** Space between the title zone and the body region. */
    readonly titleGap: 30;
    /** Body region bottom: above the footer row. */
    readonly bodyBottom: number;
    readonly cardPad: 20;
    readonly badge: 44;
    readonly bulletPitch: 1.4;
    readonly bulletGap: 10;
    readonly labelPitch: 1.3;
    readonly agendaColumns: 2;
};
export interface Look {
    /** The composition the layouts switch on. */
    style: DeckComposition;
    /** The style as chosen (playful and corporate compose as bold). */
    preset: DeckStylePreset;
    margin: number;
    gutter: number;
    radius: number;
    font: FontPair;
    head: FontPair;
    c: DeckThemeColors;
    /** The accent washed toward the background: card fills in the bold style. */
    tint: string;
    /** The accent toward the text colour: the far end of gradients. */
    deep: string;
    dark: boolean;
}
export declare function lookOf(ctx: LayoutContext): Look;
/** The first colour in `prefs` that reads on `fill` (4.5:1, or 3:1 when `large`), else black or white. */
export declare function inkOn(fill: string, prefs: string[], large?: boolean): string;
/** The title zone of a content slide under `theme`: two title lines tall, on the grid's margins. */
export declare function richTitleZone(theme: DeckThemeSpec): Frame;
/** The body region of a content slide under `theme`: from under the title zone to above the footer. */
export declare function richBodyFrame(theme: DeckThemeSpec): Frame;
/** Where the words go on a colour-field slide (cover, divider, closing) in each style. */
export declare function fieldTextFrame(styleIn: DeckStyle, margin: number): Frame;
/** The body region of a content slide. */
export declare function bodyRegion(ctx: LayoutContext): Frame;
export interface TextOpts {
    size: number;
    color: string;
    style?: FontStyle;
    font?: FontPair;
    pitch?: number;
    align?: 'left' | 'center';
    role?: TextElement['role'];
    bullets?: boolean;
    gap?: number;
    letterSpacing?: number;
}
/** Sets text in a frame and reports it when it runs past the frame. */
export declare function put(ctx: LayoutContext, region: string, f: Frame, text: string | string[], o: TextOpts, noun?: string): TextElement;
/**
 * Sets text at the largest size from `o.size` up to `max` that fits the frame,
 * then, for lists, opens the gap between items toward `maxGap` while it still
 * fits. Short content grows to fill its region instead of ending high; long
 * content keeps the base size (and reports overflow as `put` does).
 */
export declare function fill(ctx: LayoutContext, region: string, f: Frame, text: string | string[], o: TextOpts & {
    max: number;
    maxGap?: number;
}, noun?: string): TextElement;
/**
 * A big typographic opening quote mark (“), `size` points tall, drawn as two
 * filled paths (a disc with a rising tail each) so every painter draws it the
 * same and pptx keeps it as native geometry.
 */
export declare function quoteMark(_ctx: LayoutContext, x: number, y: number, size: number, color: string): SceneElement[];
/** A card in the look's manner; returns its elements and the colour its text sits on. */
export declare function card(ctx: LayoutContext, f: Frame, emphasis?: boolean): {
    elements: SceneElement[];
    fill: string;
};
/** An icon in the look's badge: a filled disc (bold), a ring (editorial) or the bare glyph (minimal). */
export declare function badge(ctx: LayoutContext, name: string | undefined, x: number, y: number, size: number, on: string): SceneElement[];
/** A tasteful empty image slot: a tint, a diagonal hatch and a centred picture glyph. */
export declare function placeholder(ctx: LayoutContext, f: Frame, radius?: number): SceneElement[];
/** The title zone: eyebrow, title on the zone's bottom edge, and the style's rule. */
export declare function heading(ctx: LayoutContext, slide: {
    eyebrow?: string;
    title: string;
}, zone?: Frame, on?: string): SceneElement[];
/** Row geometry of the bullets layout, shared with `slideCapacity`. */
export declare const BULLET_ROWS: {
    /** Space between rows (it opens toward `maxGap` when rows have room). */
    readonly gap: 6;
    readonly maxGap: 14;
    /** Space above and below the text in a row. */
    readonly vpad: 6;
    /** Inset of the marker from the row's left edge. */
    readonly inset: 14;
    /** Space between the marker and the text, and the text's right inset. */
    readonly space: 16;
    /** Line pitch of row text. */
    readonly pitch: 1.3;
};
/** The base size of bullet rows: body plus one. */
export declare function bulletRowBase(theme: DeckThemeSpec): number;
/** The marker chip's side for row text at `size`: one line's pitch plus a little. */
export declare function bulletChip(size: number): number;
/** The text column of a bullet row in a body `w` wide, for row text at `size`. */
export declare function bulletTextWidth(w: number, size: number): number;
/** Every layout key, designed. */
export declare const RICH_LAYOUTS: Record<PlainSlide['layout'], LayoutFn<PlainSlide>>;
/**
 * Splits the deck's sources into Sources pages: as many rows as fit the body
 * region once the table's padding has tightened to its floor, in order.
 */
export declare function paginateSources(ctx: LayoutContext, sources: SourcesSlide['sources'], dense?: boolean): Array<SourcesSlide['sources']>;
export declare const richSources: LayoutFn<SourcesSlide>;
//# sourceMappingURL=rich.d.ts.map