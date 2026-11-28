import type { PathCommand } from './path';
/** Stage width in points (13.333 in). */
export declare const STAGE_WIDTH = 960;
/** Stage height in points (7.5 in). */
export declare const STAGE_HEIGHT = 540;
export type FontStyle = 'regular' | 'bold' | 'italic';
/**
 * A metric-compatible font pair. The PowerPoint file names `office`; measuring,
 * SVG, PNG and PDF use `embedded`, an open font with the same advance widths.
 */
export interface FontPair {
    office: string;
    embedded: string;
}
/**
 * What a bound element shows: `text` a plain string field, `runs` a field that
 * may be rich text runs (a slide's `title`, each `bullets[i]`), `icon` an icon
 * name, `figure` a key figure's value, `chart`, `image`, and `graphic` the
 * slide's decoration.
 */
export type BindKind = 'text' | 'runs' | 'icon' | 'graphic' | 'chart' | 'image' | 'figure';
/**
 * Which DeckSpec field an element (or a paragraph) paints. `path` addresses the
 * slide in the grammar `./regions` documents (`title`, `bullets[2]`,
 * `items[1].icon`, `deck.subtitle`, ...). Decorative shapes carry no bind.
 */
export interface Bind {
    path: string;
    kind: BindKind;
}
export interface Frame {
    x: number;
    y: number;
    w: number;
    h: number;
}
/** One measured line: its text, its offset from the box's left edge, and its baseline from the box's top. */
export interface TextLine {
    text: string;
    /** Left offset from the box's x, in points (indent and centring included). */
    dx: number;
    /** Baseline from the box's y, in points. */
    baseline: number;
    /** Advance width of the line as measured, in points. */
    width: number;
    /** Present when the paragraph has runs: the line cut into styled pieces, each placed at `dx` from the line's own start. */
    segments?: TextSegment[];
}
/**
 * How a run is drawn, resolved at layout time so painters never decide
 * contrast. `color` replaces the element colour; `to` makes the glyph fill a
 * left-to-right gradient from `color`; `highlight` is a band behind the text;
 * `outline` strokes the glyphs in `color` with no fill.
 */
export interface RunLook {
    emphasis?: 'highlight' | 'accent' | 'bold' | 'underline' | 'outline' | 'gradient';
    bold?: boolean;
    color?: string;
    to?: string;
    highlight?: string;
    underline?: boolean;
    outline?: boolean;
}
/** A piece of a paragraph in one look (the PowerPoint painter writes these as runs). */
export interface TextRun extends RunLook {
    text: string;
}
/** A piece of a measured line in one look. */
export interface TextSegment extends RunLook {
    text: string;
    /** Offset from the line's start (the line's `dx`), in points. */
    dx: number;
    width: number;
}
/**
 * One paragraph in both forms: `text` unbroken (the PowerPoint painter writes it
 * as one editable paragraph and relies on the font pair to break it in the same
 * places) and `lines` measured, with baselines (SVG and PDF draw these).
 */
export interface TextParagraph {
    text: string;
    /** A hanging bullet: `char` drawn at the box's left edge, the text indented by `indent` points. */
    bullet: {
        char: string;
        indent: number;
    } | null;
    /** Extra space above this paragraph, in points (0 for the first). */
    spaceBefore: number;
    lines: TextLine[];
    /** A link target; painters that cannot carry links (the inert SVG) draw the text only. */
    link?: string;
    /** The paragraph as styled runs that join to `text`; absent for plain text. */
    runs?: TextRun[];
    /** The field this paragraph paints, when its element is a list of fields (bullets, a column's points). */
    bind?: Bind;
}
export type TextRole = 'eyebrow' | 'title' | 'subtitle' | 'body' | 'quote' | 'attribution' | 'caption' | 'footer' | 'chart-label' | 'table-cell';
export interface TextElement extends Frame {
    kind: 'text';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    role: TextRole;
    font: FontPair;
    style: FontStyle;
    /** Font size in points. */
    size: number;
    color: string;
    /** Exact line pitch in points (baseline to baseline). */
    lineHeight: number;
    /** Extra space after each character, in points. */
    letterSpacing: number;
    align: 'left' | 'center';
    /** Insets are always zero: `x`/`y` is where the first glyph column and the first line box start. */
    paragraphs: TextParagraph[];
    /** Height the paragraphs need, in points; may exceed `h` (that is a finding). */
    usedHeight: number;
    /** A soft drop shadow, for text set over a photograph. */
    shadow?: TextShadow;
}
export interface TextShadow {
    color: string;
    /** Blur radius, offsets in points; opacity 0 to 1. */
    blur: number;
    dx: number;
    dy: number;
    opacity: number;
}
/**
 * A two-stop linear gradient over a filled shape: `fill` is the first stop,
 * `to` the second. `angle` is 0 (left to right), 90 (top to bottom) or 45
 * (top-left to bottom-right). A painter that cannot draw it paints `fill`.
 */
export interface Gradient {
    to: string;
    angle: 0 | 45 | 90;
}
export interface RectElement extends Frame {
    kind: 'rect';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    fill: string | null;
    /** Corner radius in points; absent for a square rect. */
    radius?: number;
    stroke: {
        color: string;
        width: number;
        dash: boolean;
    } | null;
    /** A linear gradient from `fill` to `gradient.to`. */
    gradient?: Gradient;
    /** Fill opacity, 0 to 1 (absent = opaque). */
    opacity?: number;
}
/** An ellipse inside its frame, filled, stroked or both. */
export interface EllipseElement extends Frame {
    kind: 'ellipse';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    fill: string | null;
    stroke: {
        color: string;
        width: number;
    } | null;
    opacity?: number;
}
/**
 * A vector path in stage points: move, line, cubic and close only (see
 * `parsePath`). Icons are paths with `icon` set to the glyph name; PowerPoint
 * gets a native custom shape, so they stay editable.
 */
export interface PathElement extends Frame {
    kind: 'path';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    commands: PathCommand[];
    fill: string | null;
    stroke: {
        color: string;
        width: number;
    } | null;
    /** The icon name when the path is a glyph from the bundled icon set. */
    icon?: string;
    /** The graphic name when the path is part of a graphic from the graphics library. */
    graphic?: string;
    /** Opacity of fill and stroke, 0 to 1 (absent = opaque). */
    opacity?: number;
}
export interface LineElement {
    kind: 'line';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    color: string;
    width: number;
    /** A dashed line (absent = solid). */
    dash?: boolean;
}
export interface PolylineElement {
    kind: 'polyline';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    points: Array<[number, number]>;
    color: string;
    width: number;
}
export interface CircleElement {
    kind: 'circle';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    cx: number;
    cy: number;
    r: number;
    fill: string;
}
/** A filled polygon (pie wedges). Only inside a chart's `parts`. */
export interface PolygonElement {
    kind: 'polygon';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    points: Array<[number, number]>;
    fill: string;
}
/**
 * An image frame. No bytes ride the scene: a painter is handed the bytes for
 * `assetId` or `url` (`images` option) and draws them cropped (`cover`) or
 * fitted (`contain`) to the frame. A layout draws an image slot's placeholder
 * pattern underneath, so a painter without the bytes leaves that showing.
 */
export interface ImageElement extends Frame {
    kind: 'image';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    assetId: string | null;
    /** An https URL the host fetched on the painter's behalf. */
    url?: string;
    alt: string;
    fit: 'contain' | 'cover';
    /** Corner radius of the crop, in points. */
    radius?: number;
}
/** The primitives charts and tables are drawn from. */
export type DrawnElement = TextElement | RectElement | LineElement | PolylineElement | CircleElement | PolygonElement | EllipseElement | PathElement;
/**
 * A chart is data and drawing at once. PowerPoint gets a native chart from the
 * data plus every decision layout pinned (axis range and step, label skip,
 * fonts, colours); SVG and PDF draw `parts`. PowerPoint still places the plot
 * area inside the frame itself, so the two only resemble each other there.
 */
export interface ChartElement extends Frame {
    kind: 'chart';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    chartKind: 'bar' | 'line' | 'stacked-bar' | 'pie';
    /** A pie's slice colours, one per label (absent for other kinds, whose colours are per series). */
    pointColors?: string[];
    labels: string[];
    series: Array<{
        name: string;
        values: number[];
        color: string;
    }>;
    axis: {
        min: number;
        max: number;
        step: number;
    };
    /** Show every nth category label (1 = all). */
    labelEvery: number;
    legend: boolean;
    font: FontPair;
    fontSize: number;
    textColor: string;
    lineWidth: number;
    parts: DrawnElement[];
}
export interface TableCell {
    text: string;
    style: FontStyle;
    color: string;
    link?: string;
}
/**
 * A table: rows with heights layout measured (PowerPoint gets them as row
 * heights and may still grow a row whose wrap differs) and drawn `parts`.
 */
export interface TableElement extends Frame {
    kind: 'table';
    /** The DeckSpec field this element paints (absent for decoration). */
    bind?: Bind;
    columns: number[];
    rows: Array<{
        height: number;
        fill: string | null;
        cells: TableCell[];
    }>;
    font: FontPair;
    fontSize: number;
    /** Cell padding on every side, in points. */
    padding: number;
    ruleColor: string;
    parts: DrawnElement[];
}
export type SceneElement = TextElement | RectElement | LineElement | PolylineElement | CircleElement | EllipseElement | PathElement | ImageElement | ChartElement | TableElement;
export interface Scene {
    /** The slide id (`sources` for the generated Sources slide). */
    id: string;
    /** Zero-based position in the deck. */
    index: number;
    /** The slide's title, for outlines and bookmarks. */
    title: string;
    /** Speaker notes: the slide's notes, then what it stands on. */
    notes: string;
    background: string;
    elements: SceneElement[];
}
/** `image-missing`: an image slot with no asset; the slide shows a placeholder pattern. */
export type FindingKind = 'overflow' | 'title-wrapped' | 'crowded' | 'image-missing';
export interface LayoutFinding {
    slideId: string;
    kind: FindingKind;
    /** Which text or element the finding is about: `title`, `body`, `left column`, `chart`, ... */
    region: string;
    detail: string;
    /** For an overflow: how many points past its region the content runs. */
    byPoints?: number;
}
export interface DeckLayout {
    stage: {
        width: number;
        height: number;
    };
    scenes: Scene[];
    findings: LayoutFinding[];
}
//# sourceMappingURL=scene.d.ts.map