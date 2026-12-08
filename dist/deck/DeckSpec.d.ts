import { type DeckGraphicName } from './layout/graphics';
export type DeckTheme = 'product' | 'engineering' | 'plain';
/**
 * A theme named by id, which the HOST resolves to a theme object and hands to
 * layout. A deck names its theme; it never carries colours, fonts or sizes.
 */
export interface DeckThemeRef {
    ref: string;
}
/** Theme ids a `{ ref }` may carry: the same shape as slide ids. */
export declare const THEME_REF_PATTERN: RegExp;
/**
 * What a model is told about `theme`: it picks, it does not design. A host
 * that offers published themes lists their ids after this sentence.
 */
export declare const DECK_THEME_RULE = "theme: optional. Either one of the built-in names 'product', 'engineering' or 'plain', or { \"ref\": \"<theme id>\" } naming one of the theme ids you were given. Pick only among the ids you were given; never write colours, fonts or sizes into the deck.";
export type SlideLayout = 'title' | 'section' | 'bullets' | 'two-column' | 'chart' | 'quote' | 'image' | 'key-figures' | 'table' | 'comparison' | 'timeline' | 'agenda' | 'closing' | 'big-quote' | 'process' | 'cards' | 'matrix' | 'big-number' | 'image-text' | 'image-full' | 'people' | 'funnel' | 'kpi';
/**
 * A titled item with optional text and icon: a card, a process step, a matrix
 * quadrant. `icon` names a glyph of the bundled set (`ICON_NAMES` in `./deck/layout`).
 */
export interface DeckItem {
    title: string;
    text?: string;
    icon?: string;
}
/** A 2 x 2: axis ends (low, high) and four quadrants, top-left, top-right, bottom-left, bottom-right. */
export interface DeckMatrix {
    x: [string, string];
    y: [string, string];
    quadrants: [DeckItem, DeckItem, DeckItem, DeckItem];
}
/** One person on a team slide; `assetId` is their photo (initials when absent). */
export interface DeckPerson {
    name: string;
    role: string;
    detail?: string;
    assetId?: string;
}
/** One funnel stage, widest first: what it counts, how many, and an optional note. */
export interface DeckFunnelStage {
    label: string;
    value: string;
    detail?: string;
}
/** A citation: the document the claim came from, and (optionally) where in it. */
export interface DeckSource {
    /** The host's reference for the document (`initiative:p-auth-migration`, `report:jobs-by-status`). */
    documentId: string;
    anchor?: string;
    /** What the citation is: the claim's source, as a reader would name it. */
    title: string;
    /**
     * A human name for the document itself ("Auth migration initiative"), shown on
     * the Sources slide in place of the raw `documentId#anchor` (which is then shown
     * de-emphasised). Optional; at most 160 characters.
     */
    documentLabel?: string;
    /**
     * The collection the document belongs to, by a human name ("#launch-planning"):
     * when the Sources slide would spill onto a second page, sources sharing a
     * group collapse into one row naming the group. Without it, sources of the
     * same `documentId` collapse. Optional; at most 160 characters.
     */
    group?: string;
    /** Who wrote the cited document or message; a collapsed Sources row names its authors. Optional; at most 80 characters. */
    author?: string;
}
/** `stacked-bar` stacks the series per label; `pie` takes one series of non-negative values, one slice per label. */
export interface DeckChart {
    kind: 'bar' | 'line' | 'stacked-bar' | 'pie';
    labels: string[];
    series: Array<{
        name: string;
        values: number[];
    }>;
}
export interface DeckQuote {
    text: string;
    by: string;
}
/**
 * An image slide carries only its alt text. Nothing is fetched at render time —
 * neither the .pptx nor the SVG preview reaches the network — so the slide is a
 * framed caption until a real asset pipeline puts bytes behind it.
 */
export interface DeckImage {
    alt: string;
    /** The asset behind the image; a painter is handed its bytes. Absent: a placeholder and an `image-missing` finding. */
    assetId?: string;
    /** An https URL the host fetches for the painter, instead of an asset id. */
    url?: string;
    /** Where the picture sits on an `image-text` slide (default `left`). */
    side?: 'left' | 'right';
}
/** One big number: `value` as it should read ("42%", "$1.2M"), a label, and an optional change ("+8 pts"). */
export interface DeckFigure {
    value: string;
    label: string;
    delta?: string;
    /** One line of context under the label ("vs 71% in Q1"). */
    context?: string;
    icon?: string;
}
/** A small table of short text: a header row and up to 8 rows of the same width. */
export interface DeckTable {
    header: string[];
    rows: string[][];
}
export interface DeckComparisonSide {
    title: string;
    points: string[];
    icon?: string;
}
/** Two titled columns of points, and optionally the line that settles it. */
export interface DeckComparison {
    left: DeckComparisonSide;
    right: DeckComparisonSide;
    verdict?: string;
}
/** One dated step on a timeline. */
export interface DeckTimelineStep {
    date: string;
    label: string;
    detail?: string;
}
/** Numbered agenda items; `current` (0-based) marks where the talk is. */
export interface DeckAgenda {
    items: string[];
    current?: number;
}
/** The last word: a closing line, up to three next steps, and a contact line. */
export interface DeckClosing {
    line: string;
    nextSteps?: string[];
    contact?: string;
}
/**
 * How a run of text stands out. `highlight` paints a tinted band behind it,
 * `accent` sets it in the accent colour, `gradient` in an accent gradient,
 * `outline` draws it as an outline; a colour that would fail contrast on its
 * fill falls back to the text colour set in bold.
 */
export type DeckEmphasis = 'highlight' | 'accent' | 'bold' | 'underline' | 'outline' | 'gradient';
export declare const DECK_EMPHASES: readonly DeckEmphasis[];
/** A piece of a title or bullet, with an optional emphasis. Runs join with no separator, so spaces belong in the text. */
export interface DeckRun {
    text: string;
    emphasis?: DeckEmphasis;
}
/** A title or bullet: plain text, or runs. */
export type DeckText = string | DeckRun[];
/** The text a reader sees: runs joined, whitespace collapsed. */
export declare function plainText(t: DeckText | undefined): string;
/** The runs of a text, or undefined when it is a plain string. */
export declare function textRuns(t: DeckText | undefined): DeckRun[] | undefined;
/** Where a decoration sits: bleeding off the top-right corner, behind the whole slide, or beside the title when the title leaves room. */
export type DeckDecorationPlacement = 'corner' | 'background' | 'title';
export declare const DECK_DECORATION_PLACEMENTS: readonly DeckDecorationPlacement[];
/** A graphic from the graphics library (`GRAPHICS_CATALOGUE`) placed on a slide. */
export interface DeckDecoration {
    graphic: DeckGraphicName;
    /** Default: `background` for patterns and waves, `title` for illustrations, badges, dividers and arrows, else `corner`. */
    placement?: DeckDecorationPlacement;
}
export interface DeckSlide {
    id: string;
    layout: SlideLayout;
    title: DeckText;
    eyebrow?: string;
    bullets?: DeckText[];
    columns?: [string[], string[]];
    chart?: DeckChart;
    quote?: DeckQuote;
    image?: DeckImage;
    figures?: DeckFigure[];
    table?: DeckTable;
    comparison?: DeckComparison;
    timeline?: DeckTimelineStep[];
    agenda?: DeckAgenda;
    closing?: DeckClosing;
    /** `cards` (3 to 4) and `process` (3 to 5) items. */
    items?: DeckItem[];
    matrix?: DeckMatrix;
    people?: DeckPerson[];
    funnel?: DeckFunnelStage[];
    /** A graphic on the slide; absent takes the style's motif, `'none'` draws none. */
    decoration?: DeckDecoration | 'none';
    notes?: string;
    sources: DeckSource[];
}
/** A slide with its title and bullets as plain strings: what the layouts set. */
export type PlainSlide = Omit<DeckSlide, 'title' | 'bullets'> & {
    title: string;
    bullets?: string[];
};
/** The slide with runs flattened to plain text (layout, notes, capacity and older renderers read this). */
export declare function plainSlide(slide: DeckSlide): PlainSlide;
export interface DeckSpec {
    title: string;
    subtitle?: string;
    /** A built-in theme name, or a `{ ref }` the host resolves. */
    theme?: DeckTheme | DeckThemeRef;
    slides: DeckSlide[];
}
export declare const MAX_SLIDES = 40;
export declare const MAX_BULLETS_PER_SLIDE = 8;
export declare const MAX_BULLET_CHARS = 200;
export declare const MAX_TITLE_CHARS = 120;
export declare const MAX_SUBTITLE_CHARS = 200;
export declare const MAX_EYEBROW_CHARS = 60;
export declare const MAX_NOTES_CHARS = 2000;
export declare const MAX_CHART_LABELS = 24;
export declare const MAX_CHART_SERIES = 6;
export declare const MAX_QUOTE_CHARS = 400;
export declare const MAX_SOURCES_PER_SLIDE = 10;
/** A pie's slices each need their own colour, and every theme has at least six. */
export declare const MAX_PIE_SLICES = 6;
export declare const MIN_FIGURES = 2;
export declare const MAX_FIGURES = 4;
export declare const MAX_FIGURE_VALUE_CHARS = 12;
export declare const MAX_FIGURE_LABEL_CHARS = 60;
export declare const MAX_FIGURE_DELTA_CHARS = 24;
export declare const MAX_TABLE_ROWS = 8;
export declare const MAX_TABLE_COLUMNS = 5;
export declare const MAX_TABLE_CELL_CHARS = 40;
export declare const MAX_COMPARISON_POINTS = 5;
export declare const MAX_COMPARISON_POINT_CHARS = 120;
export declare const MAX_COMPARISON_TITLE_CHARS = 40;
export declare const MAX_VERDICT_CHARS = 140;
export declare const MIN_TIMELINE_STEPS = 3;
export declare const MAX_TIMELINE_STEPS = 6;
export declare const MAX_TIMELINE_DATE_CHARS = 16;
export declare const MAX_TIMELINE_LABEL_CHARS = 40;
export declare const MAX_TIMELINE_DETAIL_CHARS = 80;
export declare const MAX_AGENDA_ITEMS = 6;
export declare const MAX_AGENDA_ITEM_CHARS = 80;
export declare const MAX_CLOSING_LINE_CHARS = 100;
export declare const MAX_NEXT_STEPS = 3;
export declare const MAX_NEXT_STEP_CHARS = 120;
export declare const MAX_CONTACT_CHARS = 100;
export declare const MAX_ITEM_TITLE_CHARS = 40;
export declare const MAX_ITEM_TEXT_CHARS = 140;
export declare const MIN_CARDS = 3;
export declare const MAX_CARDS = 4;
export declare const MIN_PROCESS_STEPS = 3;
export declare const MAX_PROCESS_STEPS = 5;
export declare const MAX_MATRIX_AXIS_CHARS = 24;
export declare const MIN_PEOPLE = 2;
export declare const MAX_PEOPLE = 8;
export declare const MAX_PERSON_NAME_CHARS = 40;
export declare const MAX_PERSON_ROLE_CHARS = 48;
export declare const MAX_PERSON_DETAIL_CHARS = 80;
export declare const MIN_FUNNEL_STAGES = 3;
export declare const MAX_FUNNEL_STAGES = 5;
export declare const MAX_FUNNEL_LABEL_CHARS = 40;
export declare const MAX_FUNNEL_DETAIL_CHARS = 60;
export declare const MAX_IMAGE_URL_CHARS = 2000;
export declare const MAX_ASSET_ID_CHARS = 200;
export declare const MAX_STORY_BULLETS = 3;
/** Slide ids stay filename- and handle-safe: they end up in preview handles and blob keys. */
export declare const SLIDE_ID_PATTERN: RegExp;
export type DeckSpecValidation = {
    ok: true;
    spec: DeckSpec;
} | {
    ok: false;
    errors: string[];
};
/** 0.158.0: `text` without the characters an exported file may not carry (tab and line breaks stay). */
export declare function stripControlCharacters(text: string): string;
/**
 * Validates one deck. Returns every problem it found rather than the first, so
 * a draft that has to be re-asked for can be re-asked for once.
 */
export declare function validateDeckSpec(rawInput: unknown): DeckSpecValidation;
/** Validate or throw. The message lists every problem, in order. */
export declare function assertDeckSpec(input: unknown): DeckSpec;
/**
 * Pulls the deck out of whatever a model said: a bare object, a fenced block,
 * or prose with the JSON somewhere inside it. Returns `undefined` when there is
 * nothing parseable — the caller reports that, it does not improvise a deck.
 */
export declare function parseDeckSpecJson(text: string): unknown;
/** Every distinct document a deck cites, first-cited first — the Sources slide's content. */
export declare function deckSources(spec: DeckSpec): DeckSource[];
/** Rows one Sources slide holds when each row is one line; past it the slide compacts (`groupDeckSources`). */
export declare const SOURCES_ROWS_PER_SLIDE = 8;
/** One row of a compact Sources slide: the row as shown, and every source it stands for. */
export interface DeckSourceGroup {
    row: DeckSource;
    sources: DeckSource[];
}
/**
 * The compact Sources layout: sources of the same `group` (or, without one, the
 * same `documentId`) collapse into one row, in first-cited order. A row standing
 * for one source is that source unchanged; a collapsed row reads "N citations
 * from Ana, Ben, Chen +2 more" and names the group (or the shared document label,
 * or the bare document) in its document cell. Deterministic.
 */
export declare function groupDeckSources(sources: readonly DeckSource[]): DeckSourceGroup[];
/**
 * The rows a single-slide Sources renderer (SVG preview, .pptx) shows: every
 * source while they fit `SOURCES_ROWS_PER_SLIDE`, the compact rows past it.
 */
export declare function sourcesSlideRows(sources: readonly DeckSource[]): DeckSource[];
export type DeckReviseTargetField = 'title' | 'eyebrow' | 'subtitle' | 'bullets' | 'columns' | 'chart' | 'quote' | 'image' | 'notes';
export interface DeckReviseTarget {
    field: DeckReviseTargetField;
    /**
     * `bullets`: the bullet (0-based) to change — it must exist. `columns`: the
     * column, 0 or 1. Omitted: the whole field. Not allowed on any other field.
     */
    index?: number;
}
export declare const REVISE_TARGET_FIELDS: readonly DeckReviseTargetField[];
export type DeckReviseTargetValidation = {
    ok: true;
    target: DeckReviseTarget;
} | {
    ok: false;
    error: string;
};
/**
 * Checks a target against the deck it will be applied to. `slideId` must
 * already name a slide of `spec` (the caller checks that first) unless the
 * target is the deck's `subtitle`.
 */
export declare function validateReviseTarget(raw: unknown, spec: DeckSpec, slideId: string | undefined): DeckReviseTargetValidation;
/** How a target reads in a prompt, a log line or an event: "bullets[2]", "columns[1]", "notes". */
export declare function describeReviseTarget(target: DeckReviseTarget): string;
//# sourceMappingURL=DeckSpec.d.ts.map