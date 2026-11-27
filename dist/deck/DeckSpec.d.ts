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
export type SlideLayout = 'title' | 'section' | 'bullets' | 'two-column' | 'chart' | 'quote' | 'image' | 'key-figures' | 'table' | 'comparison' | 'timeline' | 'agenda' | 'closing';
/** A citation: the document the claim came from, and (optionally) where in it. */
export interface DeckSource {
    documentId: string;
    anchor?: string;
    title: string;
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
}
/** One big number: `value` as it should read ("42%", "$1.2M"), a label, and an optional change ("+8 pts"). */
export interface DeckFigure {
    value: string;
    label: string;
    delta?: string;
}
/** A small table of short text: a header row and up to 8 rows of the same width. */
export interface DeckTable {
    header: string[];
    rows: string[][];
}
export interface DeckComparisonSide {
    title: string;
    points: string[];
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
export interface DeckSlide {
    id: string;
    layout: SlideLayout;
    title: string;
    eyebrow?: string;
    bullets?: string[];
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
    notes?: string;
    sources: DeckSource[];
}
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
/** Slide ids stay filename- and handle-safe: they end up in preview handles and blob keys. */
export declare const SLIDE_ID_PATTERN: RegExp;
export type DeckSpecValidation = {
    ok: true;
    spec: DeckSpec;
} | {
    ok: false;
    errors: string[];
};
/**
 * Validates one deck. Returns every problem it found rather than the first, so
 * a draft that has to be re-asked for can be re-asked for once.
 */
export declare function validateDeckSpec(input: unknown): DeckSpecValidation;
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