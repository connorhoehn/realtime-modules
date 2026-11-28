import { type DeckSlide, type DeckSpec, type SlideLayout } from '../DeckSpec';
import { type BindKind, type Frame, type Scene } from './scene';
/** One field's hit box on a slide. */
export interface EditableRegion {
    /** The field, in the grammar above. */
    path: string;
    kind: BindKind;
    /** The painted extent of the field, padded by `pad`, clamped to the stage, in stage points. */
    box: Frame;
    /** The field's value: from `options.slide` (and `options.spec`) when given, else the painted text for text fields. */
    value?: unknown;
    /**
     * How the field's text is painted, so an in-place editor can look like the
     * slide. Present on text fields (`text`, `runs`, `figure` kinds), absent on
     * icons, charts, images and graphics. Sizes are in stage points.
     */
    text?: RegionTextStyle;
}
/** The painted text style of a region (see `EditableRegion.text`). Sizes are stage points on the 960 x 540 stage. */
export interface RegionTextStyle {
    /** The open family the previews paint with (`Carlito`, `Liberation Sans`, `Gelasio`). */
    fontFamily: string;
    /** The family the PowerPoint file names (`Calibri`, `Arial`, `Georgia`), metric-compatible with `fontFamily`. */
    officeFamily: string;
    /** Font size in points. */
    fontSize: number;
    /** CSS weight: 400 or 700. */
    fontWeight: 400 | 700;
    italic?: boolean;
    /** Text colour, `#RRGGBB`. */
    color: string;
    align: 'left' | 'center';
    /** Baseline-to-baseline pitch in points. */
    lineHeight: number;
    /** Extra space after each character, in points (absent when zero). */
    letterSpacing?: number;
    /** The slide paints the value in capitals (eyebrows, timeline dates); the value itself keeps its case. */
    uppercase?: boolean;
    /**
     * The solid colour painted behind the text (a card's fill, a table row's
     * fill, else the slide background), so an editor can cover the old text in
     * the slide's own colour. Absent when the text sits on a photograph.
     */
    background?: string;
}
export interface EditableRegionOptions {
    /** The DeckSpec slide the scene was laid out from; regions then carry its values. */
    slide?: DeckSlide;
    /** The deck, for `deck.subtitle`. */
    spec?: DeckSpec;
    /** Points added on every side of a box for hit-testing (default `REGION_PAD`). */
    pad?: number;
}
/** The default hit-test padding, in points. */
export declare const REGION_PAD = 4;
/** The paths each layout paints, beyond `title`, `eyebrow` and `decoration` (every layout). `[]` is any index. */
export declare const EDITABLE_PATHS: Record<SlideLayout, readonly string[]>;
/** What a path's field holds. */
export declare function pathKind(path: string): BindKind;
type Segment = string | number;
/** Splits a path into names and indices; throws on a path outside the grammar. */
export declare function parseFieldPath(path: string): Segment[];
/** True when `path` is in the grammar and `layout` paints it. */
export declare function isEditablePath(layout: SlideLayout, path: string): boolean;
/** The field `path` names on `slide` (`deck.subtitle` reads `spec`); undefined when absent. Throws on a malformed path. */
export declare function getAtPath(slide: DeckSlide, path: string, spec?: DeckSpec): unknown;
/**
 * A copy of `slide` with the field at `path` set to `value` (undefined removes
 * an optional field). Throws when the path is malformed, not painted by the
 * slide's layout, `deck.subtitle` (use `setInDeck`), or when the value is the
 * wrong shape for its kind. The copy is not re-validated: run
 * `validateDeckSpec` on the deck before laying it out.
 */
export declare function setAtPath(slide: DeckSlide, path: string, value: unknown): DeckSlide;
/** A copy of `spec` with the field at `path` of slide `slideId` set (`deck.subtitle` sets the deck's subtitle). */
export declare function setInDeck(spec: DeckSpec, slideId: string, path: string, value: unknown): DeckSpec;
/**
 * One region per bound field of `scene`, in reading order: top to bottom, then
 * left to right, a card's fields together (top to bottom inside the card). A
 * field painted as several elements (a badge's disc and glyph, an image slot)
 * is one region whose box covers them all. Boxes are in stage points, padded
 * by `options.pad` (default 4) and clamped to the stage. The generated Sources
 * slide has no regions.
 */
export declare function editableRegions(scene: Scene, options?: EditableRegionOptions): EditableRegion[];
/** A region's field as plain text (`runs` joined), for hosts that edit in a plain text box first. */
export declare function regionText(region: EditableRegion): string | undefined;
export {};
//# sourceMappingURL=regions.d.ts.map