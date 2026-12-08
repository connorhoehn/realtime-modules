// Vendored from platform-api src/deck/DeckSpec.ts at commit 34d17f7 (34d17f78c171b05ae1b146ed8e2fff1f7bec1de2).
// Unchanged except import paths (NodeNext `.js` suffixes). Extraction into a shared
// package is queued in docs/ui-components-queue.md — do not fork behaviour here.

// The contract a model answers with when it drafts a presentation, and the
// validator that decides whether what it said may be rendered.
//
// The generator is GROUNDED, not decorative: every slide names at least one
// source from the run's own inputs, and a slide that cites nothing is rejected
// rather than rendered with an empty footer. The rest of the rules are caps —
// a deck is a fixed surface, and a 90-word bullet is a bug in the draft, not
// something to shrink the font for.
//
// Validation is strict on purpose. Unknown keys are refused instead of being
// dropped silently, because a key the model invented is a key it believed in:
// swallowing it would render a deck that is quietly missing what was asked for.

import { ICON_NAMES } from './layout/icon-data';
import { isIconName } from './layout/icons';
import { GRAPHIC_NAMES, isGraphicName, type DeckGraphicName } from './layout/graphics';

export type DeckTheme = 'product' | 'engineering' | 'plain';

/**
 * A theme named by id, which the HOST resolves to a theme object and hands to
 * layout. A deck names its theme; it never carries colours, fonts or sizes.
 */
export interface DeckThemeRef {
  ref: string;
}

/** Theme ids a `{ ref }` may carry: the same shape as slide ids. */
export const THEME_REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/**
 * What a model is told about `theme`: it picks, it does not design. A host
 * that offers published themes lists their ids after this sentence.
 */
export const DECK_THEME_RULE =
  "theme: optional. Either one of the built-in names 'product', 'engineering' or 'plain', or { \"ref\": \"<theme id>\" } naming one of the theme ids you were given. Pick only among the ids you were given; never write colours, fonts or sizes into the deck.";

export type SlideLayout =
  | 'title' | 'section' | 'bullets' | 'two-column' | 'chart' | 'quote' | 'image'
  | 'key-figures' | 'table' | 'comparison' | 'timeline' | 'agenda' | 'closing'
  | 'big-quote' | 'process' | 'cards' | 'matrix' | 'big-number' | 'image-text' | 'image-full'
  | 'people' | 'funnel' | 'kpi';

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
  series: Array<{ name: string; values: number[] }>;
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
export const DECK_EMPHASES: readonly DeckEmphasis[] = ['highlight', 'accent', 'bold', 'underline', 'outline', 'gradient'];

/** A piece of a title or bullet, with an optional emphasis. Runs join with no separator, so spaces belong in the text. */
export interface DeckRun {
  text: string;
  emphasis?: DeckEmphasis;
}

/** A title or bullet: plain text, or runs. */
export type DeckText = string | DeckRun[];

/** The text a reader sees: runs joined, whitespace collapsed. */
export function plainText(t: DeckText | undefined): string {
  if (t === undefined) return '';
  const raw = typeof t === 'string' ? t : t.map((r) => r.text).join('');
  return raw.replace(/\s+/g, ' ').trim();
}

/** The runs of a text, or undefined when it is a plain string. */
export function textRuns(t: DeckText | undefined): DeckRun[] | undefined {
  return Array.isArray(t) ? t : undefined;
}

/** Where a decoration sits: bleeding off the top-right corner, behind the whole slide, or beside the title when the title leaves room. */
export type DeckDecorationPlacement = 'corner' | 'background' | 'title';
export const DECK_DECORATION_PLACEMENTS: readonly DeckDecorationPlacement[] = ['corner', 'background', 'title'];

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
export type PlainSlide = Omit<DeckSlide, 'title' | 'bullets'> & { title: string; bullets?: string[] };

/** The slide with runs flattened to plain text (layout, notes, capacity and older renderers read this). */
export function plainSlide(slide: DeckSlide): PlainSlide {
  const { title, bullets, ...rest } = slide;
  return { ...rest, title: plainText(title), ...(bullets ? { bullets: bullets.map((b) => plainText(b)) } : {}) };
}

export interface DeckSpec {
  title: string;
  subtitle?: string;
  /** A built-in theme name, or a `{ ref }` the host resolves. */
  theme?: DeckTheme | DeckThemeRef;
  slides: DeckSlide[];
}

// ---------------------------------------------------------------------------
// Caps — the limits a slide can hold and still be read from the back of a room
// ---------------------------------------------------------------------------

export const MAX_SLIDES = 40;
export const MAX_BULLETS_PER_SLIDE = 8;
export const MAX_BULLET_CHARS = 200;
export const MAX_TITLE_CHARS = 120;
export const MAX_SUBTITLE_CHARS = 200;
export const MAX_EYEBROW_CHARS = 60;
export const MAX_NOTES_CHARS = 2000;
export const MAX_CHART_LABELS = 24;
export const MAX_CHART_SERIES = 6;
export const MAX_QUOTE_CHARS = 400;
export const MAX_SOURCES_PER_SLIDE = 10;
/** A pie's slices each need their own colour, and every theme has at least six. */
export const MAX_PIE_SLICES = 6;
export const MIN_FIGURES = 2;
export const MAX_FIGURES = 4;
export const MAX_FIGURE_VALUE_CHARS = 12;
export const MAX_FIGURE_LABEL_CHARS = 60;
export const MAX_FIGURE_DELTA_CHARS = 24;
export const MAX_TABLE_ROWS = 8;
export const MAX_TABLE_COLUMNS = 5;
export const MAX_TABLE_CELL_CHARS = 40;
export const MAX_COMPARISON_POINTS = 5;
export const MAX_COMPARISON_POINT_CHARS = 120;
export const MAX_COMPARISON_TITLE_CHARS = 40;
export const MAX_VERDICT_CHARS = 140;
export const MIN_TIMELINE_STEPS = 3;
export const MAX_TIMELINE_STEPS = 6;
export const MAX_TIMELINE_DATE_CHARS = 16;
export const MAX_TIMELINE_LABEL_CHARS = 40;
export const MAX_TIMELINE_DETAIL_CHARS = 80;
export const MAX_AGENDA_ITEMS = 6;
export const MAX_AGENDA_ITEM_CHARS = 80;
export const MAX_CLOSING_LINE_CHARS = 100;
export const MAX_NEXT_STEPS = 3;
export const MAX_NEXT_STEP_CHARS = 120;
export const MAX_CONTACT_CHARS = 100;
export const MAX_ITEM_TITLE_CHARS = 40;
export const MAX_ITEM_TEXT_CHARS = 140;
export const MIN_CARDS = 3;
export const MAX_CARDS = 4;
export const MIN_PROCESS_STEPS = 3;
export const MAX_PROCESS_STEPS = 5;
export const MAX_MATRIX_AXIS_CHARS = 24;
export const MIN_PEOPLE = 2;
export const MAX_PEOPLE = 8;
export const MAX_PERSON_NAME_CHARS = 40;
export const MAX_PERSON_ROLE_CHARS = 48;
export const MAX_PERSON_DETAIL_CHARS = 80;
export const MIN_FUNNEL_STAGES = 3;
export const MAX_FUNNEL_STAGES = 5;
export const MAX_FUNNEL_LABEL_CHARS = 40;
export const MAX_FUNNEL_DETAIL_CHARS = 60;
export const MAX_IMAGE_URL_CHARS = 2000;
export const MAX_ASSET_ID_CHARS = 200;
export const MAX_STORY_BULLETS = 3;

/** Slide ids stay filename- and handle-safe: they end up in preview handles and blob keys. */
export const SLIDE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

const THEMES: ReadonlySet<string> = new Set(['product', 'engineering', 'plain']);
const LAYOUTS: ReadonlySet<string> = new Set([
  'title', 'section', 'bullets', 'two-column', 'chart', 'quote', 'image',
  'key-figures', 'table', 'comparison', 'timeline', 'agenda', 'closing',
  'big-quote', 'process', 'cards', 'matrix', 'big-number', 'image-text', 'image-full', 'people', 'funnel', 'kpi',
]);

const SPEC_KEYS: ReadonlySet<string> = new Set(['title', 'subtitle', 'theme', 'slides']);
const SLIDE_KEYS: ReadonlySet<string> = new Set([
  'id', 'layout', 'title', 'eyebrow', 'bullets', 'columns', 'chart', 'quote', 'image',
  'figures', 'table', 'comparison', 'timeline', 'agenda', 'closing', 'items', 'matrix', 'people', 'funnel', 'decoration', 'notes', 'sources',
]);
const THEME_REF_KEYS: ReadonlySet<string> = new Set(['ref']);
const SOURCE_KEYS: ReadonlySet<string> = new Set(['documentId', 'anchor', 'title', 'documentLabel', 'group', 'author']);
const CHART_KEYS: ReadonlySet<string> = new Set(['kind', 'labels', 'series']);
const CHART_KINDS: ReadonlySet<string> = new Set(['bar', 'line', 'stacked-bar', 'pie']);
const SERIES_KEYS: ReadonlySet<string> = new Set(['name', 'values']);
const QUOTE_KEYS: ReadonlySet<string> = new Set(['text', 'by']);
const IMAGE_KEYS: ReadonlySet<string> = new Set(['alt', 'assetId', 'url', 'side']);
const FIGURE_KEYS: ReadonlySet<string> = new Set(['value', 'label', 'delta', 'context', 'icon']);
const ITEM_KEYS: ReadonlySet<string> = new Set(['title', 'text', 'icon']);
const MATRIX_KEYS: ReadonlySet<string> = new Set(['x', 'y', 'quadrants']);
const PERSON_KEYS: ReadonlySet<string> = new Set(['name', 'role', 'detail', 'assetId']);
const FUNNEL_KEYS: ReadonlySet<string> = new Set(['label', 'value', 'detail']);
/** Which layouts may carry each owned payload. */
const OWNERS: Readonly<Record<string, readonly SlideLayout[]>> = {
  chart: ['chart', 'kpi'], quote: ['quote', 'big-quote'], image: ['image', 'image-text', 'image-full'],
  figures: ['key-figures', 'big-number', 'kpi'], table: ['table'], comparison: ['comparison'], timeline: ['timeline'],
  agenda: ['agenda'], closing: ['closing'], items: ['cards', 'process'], matrix: ['matrix'], people: ['people'], funnel: ['funnel'],
};
const TABLE_KEYS: ReadonlySet<string> = new Set(['header', 'rows']);
const COMPARISON_KEYS: ReadonlySet<string> = new Set(['left', 'right', 'verdict']);
const SIDE_KEYS: ReadonlySet<string> = new Set(['title', 'points', 'icon']);
const STEP_KEYS: ReadonlySet<string> = new Set(['date', 'label', 'detail']);
const AGENDA_KEYS: ReadonlySet<string> = new Set(['items', 'current']);
const CLOSING_KEYS: ReadonlySet<string> = new Set(['line', 'nextSteps', 'contact']);

export type DeckSpecValidation =
  | { ok: true; spec: DeckSpec }
  | { ok: false; errors: string[] };

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Collapses whitespace so a cap counts characters a reader would see. */
function clean(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  return trimmed || undefined;
}

/** Notes keep their line breaks; only trailing space goes. */
function cleanMultiline(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.replace(/[ \t]+$/gm, '').trim();
  return trimmed || undefined;
}

function unknownKeys(object: Record<string, unknown>, allowed: ReadonlySet<string>): string[] {
  return Object.keys(object).filter((key) => !allowed.has(key) && object[key] !== undefined);
}

/**
 * Characters no exported file may carry: C0 controls other than tab, line
 * feed and carriage return, DEL, unpaired surrogates and the U+FFFE / U+FFFF
 * non-characters. Every one of them makes the XML inside a .pptx ill formed.
 */
const ILL_FORMED_TEXT = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** 0.158.0: `text` without the characters an exported file may not carry (tab and line breaks stay). */
export function stripControlCharacters(text: string): string {
  return text.replace(ILL_FORMED_TEXT, '');
}

/** Every string in plain objects and arrays, stripped; anything else (bytes, numbers) passes as is. */
function stripDeep(value: unknown): unknown {
  if (typeof value === 'string') return stripControlCharacters(value);
  if (Array.isArray(value)) return value.map(stripDeep);
  if (isObject(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripDeep(v);
    return out;
  }
  return value;
}

/**
 * Validates one deck. Returns every problem it found rather than the first, so
 * a draft that has to be re-asked for can be re-asked for once.
 */
export function validateDeckSpec(rawInput: unknown): DeckSpecValidation {
  const errors: string[] = [];
  if (!isObject(rawInput)) return { ok: false, errors: ['deck: expected an object'] };
  // 0.158.0: control characters are stripped from every text before any
  // other rule runs, so a spec that passes always exports well formed and a
  // text made only of them is refused as empty.
  const input = stripDeep(rawInput) as Record<string, unknown>;

  for (const key of unknownKeys(input, SPEC_KEYS)) errors.push(`deck: unknown field '${key}'`);

  const title = clean(input.title);
  if (!title) errors.push('deck.title: required');
  else if (title.length > MAX_TITLE_CHARS) errors.push(`deck.title: longer than ${MAX_TITLE_CHARS} characters`);

  const subtitle = clean(input.subtitle);
  if (input.subtitle !== undefined && !subtitle) errors.push('deck.subtitle: must be a non-empty string when present');
  if (subtitle && subtitle.length > MAX_SUBTITLE_CHARS) errors.push(`deck.subtitle: longer than ${MAX_SUBTITLE_CHARS} characters`);

  let theme: DeckTheme | DeckThemeRef | undefined;
  if (input.theme !== undefined) theme = validateThemeChoice(input.theme, errors);

  if (!Array.isArray(input.slides) || input.slides.length === 0) {
    errors.push('deck.slides: at least one slide is required');
    return { ok: false, errors };
  }
  if (input.slides.length > MAX_SLIDES) errors.push(`deck.slides: ${input.slides.length} slides, the cap is ${MAX_SLIDES}`);

  const slides: DeckSlide[] = [];
  const seenIds = new Set<string>();
  input.slides.slice(0, MAX_SLIDES).forEach((raw, index) => {
    const slide = validateSlide(raw, index, seenIds, errors);
    if (slide) slides.push(slide);
  });

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    spec: {
      title: title as string,
      ...(subtitle ? { subtitle } : {}),
      ...(theme ? { theme } : {}),
      slides,
    },
  };
}

/**
 * A built-in name or `{ ref }`. Anything else, and above all anything carrying
 * colours, is refused: a deck chooses among published themes, it cannot
 * inject a palette.
 */
function validateThemeChoice(raw: unknown, errors: string[]): DeckTheme | DeckThemeRef | undefined {
  const rule = "deck.theme: must be 'product', 'engineering', 'plain' or { ref: '<theme id>' } naming a theme you were given";
  if (typeof raw === 'string') {
    if (THEMES.has(raw)) return raw as DeckTheme;
    errors.push(rule);
    return undefined;
  }
  if (!isObject(raw)) { errors.push(rule); return undefined; }
  const extra = unknownKeys(raw, THEME_REF_KEYS);
  if (extra.length) {
    errors.push(`deck.theme: a deck names its theme and never describes it; only { ref } is accepted, not ${extra.map((k) => `'${k}'`).join(', ')}`);
    return undefined;
  }
  const ref = typeof raw.ref === 'string' ? raw.ref.trim() : '';
  if (!THEME_REF_PATTERN.test(ref)) { errors.push(`deck.theme.ref: must match ${THEME_REF_PATTERN} (a theme id you were given)`); return undefined; }
  return { ref };
}

function validateSlide(raw: unknown, index: number, seenIds: Set<string>, errors: string[]): DeckSlide | null {
  const at = `slides[${index}]`;
  if (!isObject(raw)) { errors.push(`${at}: expected an object`); return null; }
  for (const key of unknownKeys(raw, SLIDE_KEYS)) errors.push(`${at}: unknown field '${key}'`);

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!SLIDE_ID_PATTERN.test(id)) {
    errors.push(`${at}.id: must match ${SLIDE_ID_PATTERN} (letters, digits, '_' and '-')`);
  } else if (seenIds.has(id)) {
    errors.push(`${at}.id: '${id}' is used twice`);
  } else {
    seenIds.add(id);
  }

  const layout = typeof raw.layout === 'string' ? raw.layout : '';
  if (!LAYOUTS.has(layout)) errors.push(`${at}.layout: must be one of ${[...LAYOUTS].join(', ')}`);

  const title = raw.title === undefined ? undefined : validateText(raw.title, `${at}.title`, MAX_TITLE_CHARS, errors);
  if (raw.title === undefined) errors.push(`${at}.title: required`);

  const eyebrow = clean(raw.eyebrow);
  if (raw.eyebrow !== undefined && !eyebrow) errors.push(`${at}.eyebrow: must be a non-empty string when present`);
  if (eyebrow && eyebrow.length > MAX_EYEBROW_CHARS) errors.push(`${at}.eyebrow: longer than ${MAX_EYEBROW_CHARS} characters`);

  const notes = cleanMultiline(raw.notes);
  if (notes && notes.length > MAX_NOTES_CHARS) errors.push(`${at}.notes: longer than ${MAX_NOTES_CHARS} characters`);

  const bullets = raw.bullets === undefined ? undefined : validateTextList(raw.bullets, `${at}.bullets`, errors);
  const columns = raw.columns === undefined ? undefined : validateColumns(raw.columns, at, errors);
  const chart = raw.chart === undefined ? undefined : validateChart(raw.chart, `${at}.chart`, errors);
  const quote = raw.quote === undefined ? undefined : validateQuote(raw.quote, `${at}.quote`, errors);
  const image = raw.image === undefined ? undefined : validateImage(raw.image, `${at}.image`, errors);
  const figureBounds: [number, number] = layout === 'big-number' ? [1, 1] : [MIN_FIGURES, MAX_FIGURES];
  const figures = raw.figures === undefined ? undefined : validateFigures(raw.figures, `${at}.figures`, errors, figureBounds);
  const table = raw.table === undefined ? undefined : validateTable(raw.table, `${at}.table`, errors);
  const comparison = raw.comparison === undefined ? undefined : validateComparison(raw.comparison, `${at}.comparison`, errors);
  const timeline = raw.timeline === undefined ? undefined : validateTimeline(raw.timeline, `${at}.timeline`, errors);
  const agenda = raw.agenda === undefined ? undefined : validateAgenda(raw.agenda, `${at}.agenda`, errors);
  const closing = raw.closing === undefined ? undefined : validateClosing(raw.closing, `${at}.closing`, errors);
  const itemBounds: [number, number] = layout === 'process' ? [MIN_PROCESS_STEPS, MAX_PROCESS_STEPS] : [MIN_CARDS, MAX_CARDS];
  const items = raw.items === undefined ? undefined : validateItems(raw.items, `${at}.items`, itemBounds, errors);
  const matrix = raw.matrix === undefined ? undefined : validateMatrix(raw.matrix, `${at}.matrix`, errors);
  const people = raw.people === undefined ? undefined : validatePeople(raw.people, `${at}.people`, errors);
  const funnel = raw.funnel === undefined ? undefined : validateFunnel(raw.funnel, `${at}.funnel`, errors);

  // A layout's own payload belongs to it and nowhere else; bullets are the one
  // thing every layout may carry, as supporting text.
  if (layout === 'bullets' && !bullets?.length) errors.push(`${at}: a 'bullets' slide needs at least one bullet`);
  if (layout === 'two-column' && !columns) errors.push(`${at}: a 'two-column' slide needs columns`);
  if (layout === 'chart' && !chart) errors.push(`${at}: a 'chart' slide needs a chart`);
  if (layout === 'kpi' && !chart && raw.chart === undefined) errors.push(`${at}: a 'kpi' slide needs a chart`);
  if (layout === 'quote' && !quote) errors.push(`${at}: a 'quote' slide needs a quote`);
  if (layout === 'big-quote' && !quote && raw.quote === undefined) errors.push(`${at}: a 'big-quote' slide needs a quote`);
  if (layout === 'image' && !image) errors.push(`${at}: an 'image' slide needs image.alt`);
  if ((layout === 'image-text' || layout === 'image-full') && !image && raw.image === undefined) errors.push(`${at}: an '${layout}' slide needs image.alt`);
  if (layout === 'big-number' && raw.bullets !== undefined && Array.isArray(raw.bullets) && raw.bullets.length > MAX_STORY_BULLETS) errors.push(`${at}.bullets: a 'big-number' story takes at most ${MAX_STORY_BULLETS} bullets`);
  if (columns && layout !== 'two-column') errors.push(`${at}.columns: only a 'two-column' slide may carry columns`);
  const owned: Array<[unknown, string]> = [
    [chart, 'chart'], [quote, 'quote'], [image, 'image'],
    [figures, 'figures'], [table, 'table'], [comparison, 'comparison'],
    [timeline, 'timeline'], [agenda, 'agenda'], [closing, 'closing'],
    [items, 'items'], [matrix, 'matrix'], [people, 'people'], [funnel, 'funnel'],
  ];
  for (const [value, field] of owned) {
    const owners = OWNERS[field]!;
    const sole = owners.length === 1 ? `a '${owners[0]}' slide` : `${owners.map((o) => `'${o}'`).join(', ')} slides`;
    const needs = (['figures', 'table', 'comparison', 'timeline', 'agenda', 'closing', 'items', 'matrix', 'people', 'funnel'] as const).includes(field as never);
    if (needs && owners.includes(layout as SlideLayout) && !value && raw[field] === undefined) errors.push(`${at}: a '${layout}' slide needs ${field}`);
    if (value && !owners.includes(layout as SlideLayout)) {
      const noun = ({ chart: 'a chart', quote: 'a quote', image: 'an image' } as Record<string, string>)[field] ?? field;
      errors.push(`${at}.${field}: only ${sole} may carry ${noun}`);
    }
  }
  if (layout === 'chart' && chart && chart.kind === 'pie' && chart.series.length !== 1) errors.push(`${at}.chart.series: a pie takes exactly one series`);
  if (layout === 'chart' && chart && chart.kind === 'pie' && chart.labels.length > MAX_PIE_SLICES) errors.push(`${at}.chart.labels: a pie takes at most ${MAX_PIE_SLICES} slices`);

  const sources = validateSources(raw.sources, at, errors);
  const decoration = raw.decoration === undefined ? undefined : validateDecoration(raw.decoration, `${at}.decoration`, errors);

  if (!id || !title || !LAYOUTS.has(layout)) return null;
  return {
    id,
    layout: layout as SlideLayout,
    title,
    ...(eyebrow ? { eyebrow } : {}),
    ...(bullets?.length ? { bullets } : {}),
    ...(columns ? { columns } : {}),
    ...(chart ? { chart } : {}),
    ...(quote ? { quote } : {}),
    ...(image ? { image } : {}),
    ...(figures ? { figures } : {}),
    ...(table ? { table } : {}),
    ...(comparison ? { comparison } : {}),
    ...(timeline ? { timeline } : {}),
    ...(agenda ? { agenda } : {}),
    ...(closing ? { closing } : {}),
    ...(items ? { items } : {}),
    ...(matrix ? { matrix } : {}),
    ...(people ? { people } : {}),
    ...(funnel ? { funnel } : {}),
    ...(decoration ? { decoration } : {}),
    ...(notes ? { notes } : {}),
    sources,
  };
}

const DECORATION_KEYS: ReadonlySet<string> = new Set(['graphic', 'placement']);

function validateDecoration(raw: unknown, at: string, errors: string[]): DeckDecoration | 'none' | undefined {
  if (raw === 'none') return 'none';
  if (!isObject(raw)) { errors.push(`${at}: expected 'none' or { graphic, placement? }`); return undefined; }
  for (const key of unknownKeys(raw, DECORATION_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  if (!isGraphicName(raw.graphic)) { errors.push(`${at}.graphic: unknown graphic '${String(raw.graphic)}'; use one of ${GRAPHIC_NAMES.join(', ')}`); return undefined; }
  if (raw.placement !== undefined && !(DECK_DECORATION_PLACEMENTS as readonly unknown[]).includes(raw.placement)) {
    errors.push(`${at}.placement: must be one of ${DECK_DECORATION_PLACEMENTS.join(', ')}`); return undefined;
  }
  return { graphic: raw.graphic, ...(raw.placement ? { placement: raw.placement as DeckDecorationPlacement } : {}) };
}

const RUN_KEYS: ReadonlySet<string> = new Set(['text', 'emphasis']);

/**
 * A title or bullet: a string, or an array of runs. Caps apply to the joined
 * plain text. Runs keep their spaces (only line breaks and tabs become
 * spaces), so "Grow " + "faster" reads "Grow faster".
 */
function validateText(raw: unknown, at: string, maxChars: number, errors: string[]): DeckText | undefined {
  if (typeof raw === 'string') {
    const text = clean(raw);
    if (!text) { errors.push(`${at}: must be a non-empty string`); return undefined; }
    if (text.length > maxChars) { errors.push(`${at}: longer than ${maxChars} characters`); return undefined; }
    return text;
  }
  if (!Array.isArray(raw)) { errors.push(`${at}: expected a string or an array of runs`); return undefined; }
  if (!raw.length) { errors.push(`${at}: an array of runs must not be empty`); return undefined; }
  const runs: DeckRun[] = [];
  let ok = true;
  raw.forEach((r, i) => {
    if (!isObject(r)) { errors.push(`${at}[${i}]: expected a run { text, emphasis? }`); ok = false; return; }
    for (const key of unknownKeys(r, RUN_KEYS)) { errors.push(`${at}[${i}]: unknown field '${key}'`); ok = false; }
    if (typeof r.text !== 'string' || !r.text.trim()) { errors.push(`${at}[${i}].text: must be a non-empty string`); ok = false; return; }
    if (r.emphasis !== undefined && !(DECK_EMPHASES as readonly unknown[]).includes(r.emphasis)) {
      errors.push(`${at}[${i}].emphasis: must be one of ${DECK_EMPHASES.join(', ')}`); ok = false; return;
    }
    runs.push({ text: r.text.replace(/[\t\r\n]+/g, ' '), ...(r.emphasis ? { emphasis: r.emphasis as DeckEmphasis } : {}) });
  });
  if (!ok) return undefined;
  const plain = plainText(runs);
  if (plain.length > maxChars) { errors.push(`${at}: longer than ${maxChars} characters`); return undefined; }
  return runs;
}

function validateTextList(raw: unknown, at: string, errors: string[]): DeckText[] {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of strings or runs`); return []; }
  if (raw.length > MAX_BULLETS_PER_SLIDE) errors.push(`${at}: ${raw.length} bullets, the cap is ${MAX_BULLETS_PER_SLIDE}`);
  const out: DeckText[] = [];
  raw.slice(0, MAX_BULLETS_PER_SLIDE).forEach((item, index) => {
    const t = validateText(item, `${at}[${index}]`, MAX_BULLET_CHARS, errors);
    if (t !== undefined) out.push(t);
  });
  return out;
}

function validateBullets(raw: unknown, at: string, errors: string[]): string[] {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of strings`); return []; }
  if (raw.length > MAX_BULLETS_PER_SLIDE) errors.push(`${at}: ${raw.length} bullets, the cap is ${MAX_BULLETS_PER_SLIDE}`);
  const out: string[] = [];
  raw.slice(0, MAX_BULLETS_PER_SLIDE).forEach((item, index) => {
    const text = clean(item);
    if (!text) { errors.push(`${at}[${index}]: must be a non-empty string`); return; }
    if (text.length > MAX_BULLET_CHARS) { errors.push(`${at}[${index}]: longer than ${MAX_BULLET_CHARS} characters`); return; }
    out.push(text);
  });
  return out;
}

function validateColumns(raw: unknown, at: string, errors: string[]): [string[], string[]] | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) { errors.push(`${at}.columns: expected exactly two arrays of bullets`); return undefined; }
  const left = validateBullets(raw[0], `${at}.columns[0]`, errors);
  const right = validateBullets(raw[1], `${at}.columns[1]`, errors);
  if (!left.length && !right.length) { errors.push(`${at}.columns: both columns are empty`); return undefined; }
  return [left, right];
}

function validateChart(raw: unknown, at: string, errors: string[]): DeckChart | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected an object`); return undefined; }
  for (const key of unknownKeys(raw, CHART_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const kind = typeof raw.kind === 'string' && CHART_KINDS.has(raw.kind) ? raw.kind as DeckChart['kind'] : undefined;
  if (!kind) errors.push(`${at}.kind: must be 'bar', 'line', 'stacked-bar' or 'pie'`);

  const labels: string[] = [];
  if (!Array.isArray(raw.labels) || raw.labels.length === 0) {
    errors.push(`${at}.labels: at least one label is required`);
  } else {
    if (raw.labels.length > MAX_CHART_LABELS) errors.push(`${at}.labels: ${raw.labels.length} labels, the cap is ${MAX_CHART_LABELS}`);
    raw.labels.slice(0, MAX_CHART_LABELS).forEach((label, index) => {
      const text = clean(label);
      if (!text) { errors.push(`${at}.labels[${index}]: must be a non-empty string`); return; }
      labels.push(text.slice(0, 40));
    });
  }

  const series: DeckChart['series'] = [];
  if (!Array.isArray(raw.series) || raw.series.length === 0) {
    errors.push(`${at}.series: at least one series is required`);
  } else {
    if (raw.series.length > MAX_CHART_SERIES) errors.push(`${at}.series: ${raw.series.length} series, the cap is ${MAX_CHART_SERIES}`);
    raw.series.slice(0, MAX_CHART_SERIES).forEach((entry, index) => {
      const where = `${at}.series[${index}]`;
      if (!isObject(entry)) { errors.push(`${where}: expected an object`); return; }
      for (const key of unknownKeys(entry, SERIES_KEYS)) errors.push(`${where}: unknown field '${key}'`);
      const name = clean(entry.name);
      if (!name) { errors.push(`${where}.name: required`); return; }
      if (!Array.isArray(entry.values) || entry.values.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
        errors.push(`${where}.values: expected finite numbers`);
        return;
      }
      if (entry.values.length !== labels.length) {
        errors.push(`${where}.values: ${entry.values.length} values for ${labels.length} labels`);
        return;
      }
      if (kind === 'pie' && (entry.values as number[]).some((v) => v < 0)) { errors.push(`${where}.values: a pie's values must be 0 or more`); return; }
      if (kind === 'pie' && !(entry.values as number[]).some((v) => v > 0)) { errors.push(`${where}.values: a pie needs at least one value above 0`); return; }
      series.push({ name: name.slice(0, 40), values: entry.values as number[] });
    });
  }

  if (!kind || !labels.length || !series.length) return undefined;
  return { kind, labels, series };
}

function validateQuote(raw: unknown, at: string, errors: string[]): DeckQuote | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected an object`); return undefined; }
  for (const key of unknownKeys(raw, QUOTE_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const text = clean(raw.text);
  const by = clean(raw.by);
  if (!text) errors.push(`${at}.text: required`);
  else if (text.length > MAX_QUOTE_CHARS) errors.push(`${at}.text: longer than ${MAX_QUOTE_CHARS} characters`);
  if (!by) errors.push(`${at}.by: required — an unattributed quote is not a source`);
  if (!text || !by) return undefined;
  return { text, by: by.slice(0, 80) };
}

function validateImage(raw: unknown, at: string, errors: string[]): DeckImage | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected an object`); return undefined; }
  for (const key of unknownKeys(raw, IMAGE_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const alt = clean(raw.alt);
  if (!alt) { errors.push(`${at}.alt: required`); return undefined; }
  if (alt.length > MAX_BULLET_CHARS) { errors.push(`${at}.alt: longer than ${MAX_BULLET_CHARS} characters`); return undefined; }
  const assetId = shortText(raw.assetId, `${at}.assetId`, MAX_ASSET_ID_CHARS, errors, false);
  let url: string | undefined;
  if (raw.url !== undefined) {
    url = typeof raw.url === 'string' ? raw.url.trim() : '';
    if (!/^https:\/\/[^\s]+$/.test(url) || url.length > MAX_IMAGE_URL_CHARS) { errors.push(`${at}.url: must be an https URL of at most ${MAX_IMAGE_URL_CHARS} characters`); url = undefined; }
  }
  if (raw.side !== undefined && raw.side !== 'left' && raw.side !== 'right') errors.push(`${at}.side: must be 'left' or 'right'`);
  const side = raw.side === 'left' || raw.side === 'right' ? raw.side : undefined;
  return { alt, ...(assetId ? { assetId } : {}), ...(url ? { url } : {}), ...(side ? { side } : {}) };
}

/** An optional icon name from the bundled set. */
function iconField(raw: unknown, at: string, errors: string[]): string | undefined {
  if (raw === undefined) return undefined;
  if (!isIconName(raw)) { errors.push(`${at}: unknown icon '${String(raw)}'; use one of ${ICON_NAMES.join(', ')}`); return undefined; }
  return raw;
}

function validateItem(raw: unknown, at: string, errors: string[]): DeckItem | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected { title, text?, icon? }`); return undefined; }
  for (const key of unknownKeys(raw, ITEM_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const title = shortText(raw.title, `${at}.title`, MAX_ITEM_TITLE_CHARS, errors);
  const text = shortText(raw.text, `${at}.text`, MAX_ITEM_TEXT_CHARS, errors, false);
  const icon = iconField(raw.icon, `${at}.icon`, errors);
  return title ? { title, ...(text ? { text } : {}), ...(icon ? { icon } : {}) } : undefined;
}

function validateItems(raw: unknown, at: string, [min, max]: [number, number], errors: string[]): DeckItem[] | undefined {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of { title, text?, icon? }`); return undefined; }
  if (raw.length < min || raw.length > max) errors.push(`${at}: ${raw.length} items, expected ${min} to ${max}`);
  const before = errors.length;
  const out = raw.slice(0, max).map((v, i) => validateItem(v, `${at}[${i}]`, errors));
  return errors.length === before && raw.length >= min && raw.length <= max ? out as DeckItem[] : undefined;
}

function validateMatrix(raw: unknown, at: string, errors: string[]): DeckMatrix | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected { x, y, quadrants }`); return undefined; }
  for (const key of unknownKeys(raw, MATRIX_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const before = errors.length;
  const x = textList(raw.x, `${at}.x`, 2, 2, MAX_MATRIX_AXIS_CHARS, errors);
  const y = textList(raw.y, `${at}.y`, 2, 2, MAX_MATRIX_AXIS_CHARS, errors);
  if (!Array.isArray(raw.quadrants) || raw.quadrants.length !== 4) { errors.push(`${at}.quadrants: exactly four { title, text?, icon? }, top-left, top-right, bottom-left, bottom-right`); return undefined; }
  const quadrants = raw.quadrants.map((v, i) => validateItem(v, `${at}.quadrants[${i}]`, errors));
  if (errors.length !== before) return undefined;
  return { x: x as [string, string], y: y as [string, string], quadrants: quadrants as DeckMatrix['quadrants'] };
}

function validatePeople(raw: unknown, at: string, errors: string[]): DeckPerson[] | undefined {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of { name, role, detail?, assetId? }`); return undefined; }
  if (raw.length < MIN_PEOPLE || raw.length > MAX_PEOPLE) errors.push(`${at}: ${raw.length} people, expected ${MIN_PEOPLE} to ${MAX_PEOPLE}`);
  const before = errors.length;
  const out: DeckPerson[] = [];
  raw.slice(0, MAX_PEOPLE).forEach((v, i) => {
    const where = `${at}[${i}]`;
    if (!isObject(v)) { errors.push(`${where}: expected an object`); return; }
    for (const key of unknownKeys(v, PERSON_KEYS)) errors.push(`${where}: unknown field '${key}'`);
    const name = shortText(v.name, `${where}.name`, MAX_PERSON_NAME_CHARS, errors);
    const role = shortText(v.role, `${where}.role`, MAX_PERSON_ROLE_CHARS, errors);
    const detail = shortText(v.detail, `${where}.detail`, MAX_PERSON_DETAIL_CHARS, errors, false);
    const assetId = shortText(v.assetId, `${where}.assetId`, MAX_ASSET_ID_CHARS, errors, false);
    if (name && role) out.push({ name, role, ...(detail ? { detail } : {}), ...(assetId ? { assetId } : {}) });
  });
  return errors.length === before && raw.length >= MIN_PEOPLE && raw.length <= MAX_PEOPLE ? out : undefined;
}

function validateFunnel(raw: unknown, at: string, errors: string[]): DeckFunnelStage[] | undefined {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of { label, value, detail? }`); return undefined; }
  if (raw.length < MIN_FUNNEL_STAGES || raw.length > MAX_FUNNEL_STAGES) errors.push(`${at}: ${raw.length} stages, expected ${MIN_FUNNEL_STAGES} to ${MAX_FUNNEL_STAGES}`);
  const before = errors.length;
  const out: DeckFunnelStage[] = [];
  raw.slice(0, MAX_FUNNEL_STAGES).forEach((v, i) => {
    const where = `${at}[${i}]`;
    if (!isObject(v)) { errors.push(`${where}: expected an object`); return; }
    for (const key of unknownKeys(v, FUNNEL_KEYS)) errors.push(`${where}: unknown field '${key}'`);
    const label = shortText(v.label, `${where}.label`, MAX_FUNNEL_LABEL_CHARS, errors);
    const value = shortText(v.value, `${where}.value`, MAX_FIGURE_VALUE_CHARS, errors);
    const detail = shortText(v.detail, `${where}.detail`, MAX_FUNNEL_DETAIL_CHARS, errors, false);
    if (label && value) out.push({ label, value, ...(detail ? { detail } : {}) });
  });
  return errors.length === before && raw.length >= MIN_FUNNEL_STAGES && raw.length <= MAX_FUNNEL_STAGES ? out : undefined;
}

/** A required short string, collapsed, within `max` characters; pushes the error and returns undefined otherwise. */
function shortText(raw: unknown, at: string, max: number, errors: string[], required = true): string | undefined {
  const text = clean(raw);
  if (raw === undefined && !required) return undefined;
  if (!text) { errors.push(required ? `${at}: required` : `${at}: must be a non-empty string when present`); return undefined; }
  if (text.length > max) { errors.push(`${at}: longer than ${max} characters`); return undefined; }
  return text;
}

/** An array of short strings between `min` and `max` long. */
function textList(raw: unknown, at: string, min: number, max: number, maxChars: number, errors: string[]): string[] {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of strings`); return []; }
  if (raw.length < min) errors.push(`${at}: ${raw.length} item${raw.length === 1 ? '' : 's'}, at least ${min} needed`);
  if (raw.length > max) errors.push(`${at}: ${raw.length} items, the cap is ${max}`);
  const out: string[] = [];
  raw.slice(0, max).forEach((item, i) => {
    const text = shortText(item, `${at}[${i}]`, maxChars, errors);
    if (text) out.push(text);
  });
  return out;
}

function validateFigures(raw: unknown, at: string, errors: string[], [minF, maxF]: [number, number] = [MIN_FIGURES, MAX_FIGURES]): DeckFigure[] | undefined {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of { value, label, delta?, context?, icon? }`); return undefined; }
  if (raw.length < minF || raw.length > maxF) errors.push(`${at}: ${raw.length} figures, expected ${minF === maxF ? `exactly ${minF}` : `${minF} to ${maxF}`}`);
  const out: DeckFigure[] = [];
  raw.slice(0, MAX_FIGURES).forEach((entry, i) => {
    const where = `${at}[${i}]`;
    if (!isObject(entry)) { errors.push(`${where}: expected an object`); return; }
    for (const key of unknownKeys(entry, FIGURE_KEYS)) errors.push(`${where}: unknown field '${key}'`);
    const value = shortText(entry.value, `${where}.value`, MAX_FIGURE_VALUE_CHARS, errors);
    const label = shortText(entry.label, `${where}.label`, MAX_FIGURE_LABEL_CHARS, errors);
    const delta = shortText(entry.delta, `${where}.delta`, MAX_FIGURE_DELTA_CHARS, errors, false);
    const context = shortText(entry.context, `${where}.context`, MAX_FIGURE_LABEL_CHARS, errors, false);
    const icon = iconField(entry.icon, `${where}.icon`, errors);
    if (value && label) out.push({ value, label, ...(delta ? { delta } : {}), ...(context ? { context } : {}), ...(icon ? { icon } : {}) });
  });
  return out.length >= minF && out.length <= maxF && out.length === raw.length ? out : undefined;
}

function validateTable(raw: unknown, at: string, errors: string[]): DeckTable | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected { header, rows }`); return undefined; }
  for (const key of unknownKeys(raw, TABLE_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const before = errors.length;
  const header = textList(raw.header, `${at}.header`, 1, MAX_TABLE_COLUMNS, MAX_TABLE_CELL_CHARS, errors);
  const rows: string[][] = [];
  if (!Array.isArray(raw.rows) || raw.rows.length === 0) errors.push(`${at}.rows: at least one row is required`);
  else {
    if (raw.rows.length > MAX_TABLE_ROWS) errors.push(`${at}.rows: ${raw.rows.length} rows, the cap is ${MAX_TABLE_ROWS}`);
    raw.rows.slice(0, MAX_TABLE_ROWS).forEach((row, i) => {
      const where = `${at}.rows[${i}]`;
      if (!Array.isArray(row)) { errors.push(`${where}: expected an array of strings`); return; }
      if (row.length !== header.length) { errors.push(`${where}: ${row.length} cells for ${header.length} columns`); return; }
      // An empty cell is allowed (a blank in a table reads as "none"); a long one is not.
      const cells = row.map((cell, j) => {
        if (cell === '' ) return '';
        return shortText(cell, `${where}[${j}]`, MAX_TABLE_CELL_CHARS, errors) ?? '';
      });
      rows.push(cells);
    });
  }
  return errors.length === before ? { header, rows } : undefined;
}

function validateComparison(raw: unknown, at: string, errors: string[]): DeckComparison | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected { left, right, verdict? }`); return undefined; }
  for (const key of unknownKeys(raw, COMPARISON_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const before = errors.length;
  const side = (v: unknown, where: string): DeckComparisonSide | undefined => {
    if (!isObject(v)) { errors.push(`${where}: expected { title, points }`); return undefined; }
    for (const key of unknownKeys(v, SIDE_KEYS)) errors.push(`${where}: unknown field '${key}'`);
    const title = shortText(v.title, `${where}.title`, MAX_COMPARISON_TITLE_CHARS, errors);
    const points = textList(v.points, `${where}.points`, 1, MAX_COMPARISON_POINTS, MAX_COMPARISON_POINT_CHARS, errors);
    const icon = iconField(v.icon, `${where}.icon`, errors);
    return title ? { title, points, ...(icon ? { icon } : {}) } : undefined;
  };
  const left = side(raw.left, `${at}.left`);
  const right = side(raw.right, `${at}.right`);
  const verdict = shortText(raw.verdict, `${at}.verdict`, MAX_VERDICT_CHARS, errors, false);
  if (errors.length !== before || !left || !right) return undefined;
  return { left, right, ...(verdict ? { verdict } : {}) };
}

function validateTimeline(raw: unknown, at: string, errors: string[]): DeckTimelineStep[] | undefined {
  if (!Array.isArray(raw)) { errors.push(`${at}: expected an array of { date, label, detail? }`); return undefined; }
  const before = errors.length;
  if (raw.length < MIN_TIMELINE_STEPS || raw.length > MAX_TIMELINE_STEPS) errors.push(`${at}: ${raw.length} steps, expected ${MIN_TIMELINE_STEPS} to ${MAX_TIMELINE_STEPS}`);
  const out: DeckTimelineStep[] = [];
  raw.slice(0, MAX_TIMELINE_STEPS).forEach((entry, i) => {
    const where = `${at}[${i}]`;
    if (!isObject(entry)) { errors.push(`${where}: expected an object`); return; }
    for (const key of unknownKeys(entry, STEP_KEYS)) errors.push(`${where}: unknown field '${key}'`);
    const date = shortText(entry.date, `${where}.date`, MAX_TIMELINE_DATE_CHARS, errors);
    const label = shortText(entry.label, `${where}.label`, MAX_TIMELINE_LABEL_CHARS, errors);
    const detail = shortText(entry.detail, `${where}.detail`, MAX_TIMELINE_DETAIL_CHARS, errors, false);
    if (date && label) out.push({ date, label, ...(detail ? { detail } : {}) });
  });
  return errors.length === before ? out : undefined;
}

function validateAgenda(raw: unknown, at: string, errors: string[]): DeckAgenda | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected { items, current? }`); return undefined; }
  for (const key of unknownKeys(raw, AGENDA_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const before = errors.length;
  const items = textList(raw.items, `${at}.items`, 1, MAX_AGENDA_ITEMS, MAX_AGENDA_ITEM_CHARS, errors);
  let current: number | undefined;
  if (raw.current !== undefined) {
    if (typeof raw.current !== 'number' || !Number.isInteger(raw.current) || raw.current < 0 || raw.current >= items.length) {
      errors.push(`${at}.current: must be the 0-based position of one of the ${items.length} items`);
    } else current = raw.current;
  }
  return errors.length === before ? { items, ...(current !== undefined ? { current } : {}) } : undefined;
}

function validateClosing(raw: unknown, at: string, errors: string[]): DeckClosing | undefined {
  if (!isObject(raw)) { errors.push(`${at}: expected { line, nextSteps?, contact? }`); return undefined; }
  for (const key of unknownKeys(raw, CLOSING_KEYS)) errors.push(`${at}: unknown field '${key}'`);
  const before = errors.length;
  const line = shortText(raw.line, `${at}.line`, MAX_CLOSING_LINE_CHARS, errors);
  const nextSteps = raw.nextSteps === undefined ? undefined : textList(raw.nextSteps, `${at}.nextSteps`, 1, MAX_NEXT_STEPS, MAX_NEXT_STEP_CHARS, errors);
  const contact = shortText(raw.contact, `${at}.contact`, MAX_CONTACT_CHARS, errors, false);
  if (errors.length !== before || !line) return undefined;
  return { line, ...(nextSteps?.length ? { nextSteps } : {}), ...(contact ? { contact } : {}) };
}

/**
 * The rule that makes this a grounded generator: a slide with no citation is
 * refused. Rendering it would be the deck asserting something no input said.
 */
function validateSources(raw: unknown, at: string, errors: string[]): DeckSource[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    errors.push(`${at}.sources: every slide must cite at least one source document`);
    return [];
  }
  if (raw.length > MAX_SOURCES_PER_SLIDE) errors.push(`${at}.sources: ${raw.length} sources, the cap is ${MAX_SOURCES_PER_SLIDE}`);
  const out: DeckSource[] = [];
  raw.slice(0, MAX_SOURCES_PER_SLIDE).forEach((entry, index) => {
    const where = `${at}.sources[${index}]`;
    if (!isObject(entry)) { errors.push(`${where}: expected an object`); return; }
    for (const key of unknownKeys(entry, SOURCE_KEYS)) errors.push(`${where}: unknown field '${key}'`);
    const documentId = clean(entry.documentId);
    const title = clean(entry.title);
    const anchor = clean(entry.anchor);
    const documentLabel = clean(entry.documentLabel);
    const group = clean(entry.group);
    const author = clean(entry.author);
    if (!documentId) { errors.push(`${where}.documentId: required`); return; }
    if (!title) { errors.push(`${where}.title: required`); return; }
    out.push({
      documentId: documentId.slice(0, 200),
      ...(anchor ? { anchor: anchor.slice(0, 120) } : {}),
      title: title.slice(0, 160),
      ...(documentLabel ? { documentLabel: documentLabel.slice(0, 160) } : {}),
      ...(group ? { group: group.slice(0, 160) } : {}),
      ...(author ? { author: author.slice(0, 80) } : {}),
    });
  });
  if (!out.length) errors.push(`${at}.sources: no usable source survived validation`);
  return out;
}

/** Validate or throw. The message lists every problem, in order. */
export function assertDeckSpec(input: unknown): DeckSpec {
  const result = validateDeckSpec(input);
  if (result.ok) return result.spec;
  throw new Error(`invalid DeckSpec: ${result.errors.join('; ')}`);
}

/**
 * Pulls the deck out of whatever a model said: a bare object, a fenced block,
 * or prose with the JSON somewhere inside it. Returns `undefined` when there is
 * nothing parseable — the caller reports that, it does not improvise a deck.
 */
export function parseDeckSpecJson(text: string): unknown {
  if (typeof text !== 'string') return undefined;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = [fenced?.[1], text].filter((value): value is string => typeof value === 'string');
  for (const candidate of candidates) {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start < 0 || end <= start) continue;
    try {
      return JSON.parse(candidate.slice(start, end + 1));
    } catch {
      continue;
    }
  }
  return undefined;
}

/** Every distinct document a deck cites, first-cited first — the Sources slide's content. */
export function deckSources(spec: DeckSpec): DeckSource[] {
  const seen = new Map<string, DeckSource>();
  for (const slide of spec.slides) {
    for (const source of slide.sources) {
      const key = `${source.documentId}#${source.anchor ?? ''}`;
      if (!seen.has(key)) seen.set(key, source);
    }
  }
  return [...seen.values()];
}

/** Rows one Sources slide holds when each row is one line; past it the slide compacts (`groupDeckSources`). */
export const SOURCES_ROWS_PER_SLIDE = 8;

/** One row of a compact Sources slide: the row as shown, and every source it stands for. */
export interface DeckSourceGroup {
  row: DeckSource;
  sources: DeckSource[];
}

const AUTHORS_SHOWN = 3;

/**
 * The compact Sources layout: sources of the same `group` (or, without one, the
 * same `documentId`) collapse into one row, in first-cited order. A row standing
 * for one source is that source unchanged; a collapsed row reads "N citations
 * from Ana, Ben, Chen +2 more" and names the group (or the shared document label,
 * or the bare document) in its document cell. Deterministic.
 */
export function groupDeckSources(sources: readonly DeckSource[]): DeckSourceGroup[] {
  const groups = new Map<string, DeckSource[]>();
  for (const source of sources) {
    const key = source.group !== undefined ? `group:${source.group}` : `doc:${source.documentId}`;
    const members = groups.get(key);
    if (members) members.push(source); else groups.set(key, [source]);
  }
  return [...groups.values()].map((members): DeckSourceGroup => {
    const first = members[0]!;
    if (members.length === 1) return { row: first, sources: members };
    const authors = [...new Set(members.map((m) => m.author).filter((a): a is string => !!a))];
    const named = authors.length > AUTHORS_SHOWN
      ? `${authors.slice(0, AUTHORS_SHOWN).join(', ')} +${authors.length - AUTHORS_SHOWN} more`
      : authors.join(', ');
    const labels = new Set(members.map((m) => m.documentLabel));
    const label = first.group ?? (labels.size === 1 ? first.documentLabel : undefined);
    const row: DeckSource = {
      documentId: first.documentId,
      title: `${members.length} citations${named ? ` from ${named}` : ''}`,
      ...(label ? { documentLabel: label } : {}),
      ...(first.group ? { group: first.group } : {}),
    };
    return { row, sources: members };
  });
}

/**
 * The rows a single-slide Sources renderer (SVG preview, .pptx) shows: every
 * source while they fit `SOURCES_ROWS_PER_SLIDE`, the compact rows past it.
 */
export function sourcesSlideRows(sources: readonly DeckSource[]): DeckSource[] {
  return sources.length > SOURCES_ROWS_PER_SLIDE ? groupDeckSources(sources).map((g) => g.row) : [...sources];
}

// ---------------------------------------------------------------------------
// Revise targets — "revise the third bullet" without element ids
// ---------------------------------------------------------------------------
//
// A slide's parts have no ids below the slide (bullets, columns and the quote
// are plain strings), and the layouts are typed. So an element is addressed by
// the FIELD it lives in plus, for a list, its position — never by an id the
// spec does not carry. `subtitle` is the deck's own field (the cover shows it);
// every other field belongs to the slide `slideId` names, and only to a layout
// that may carry it.

export type DeckReviseTargetField =
  | 'title' | 'eyebrow' | 'subtitle' | 'bullets' | 'columns' | 'chart' | 'quote' | 'image' | 'notes';

export interface DeckReviseTarget {
  field: DeckReviseTargetField;
  /**
   * `bullets`: the bullet (0-based) to change — it must exist. `columns`: the
   * column, 0 or 1. Omitted: the whole field. Not allowed on any other field.
   */
  index?: number;
}

export const REVISE_TARGET_FIELDS: readonly DeckReviseTargetField[] = [
  'title', 'eyebrow', 'subtitle', 'bullets', 'columns', 'chart', 'quote', 'image', 'notes',
];

/** Fields a slide may carry whatever its layout; the rest belong to one layout. */
const ANY_LAYOUT_FIELDS: ReadonlySet<DeckReviseTargetField> = new Set(['title', 'eyebrow', 'bullets', 'notes']);
const LAYOUT_OF_FIELD: Partial<Record<DeckReviseTargetField, SlideLayout>> = {
  columns: 'two-column', chart: 'chart', quote: 'quote', image: 'image',
};

export type DeckReviseTargetValidation =
  | { ok: true; target: DeckReviseTarget }
  | { ok: false; error: string };

/**
 * Checks a target against the deck it will be applied to. `slideId` must
 * already name a slide of `spec` (the caller checks that first) unless the
 * target is the deck's `subtitle`.
 */
export function validateReviseTarget(raw: unknown, spec: DeckSpec, slideId: string | undefined): DeckReviseTargetValidation {
  if (!isObject(raw)) return { ok: false, error: 'target must be an object: { field, index? }' };
  const extra = Object.keys(raw).filter((key) => key !== 'field' && key !== 'index' && raw[key] !== undefined);
  if (extra.length) return { ok: false, error: `target: unknown field '${extra[0]}'` };
  const field = raw.field;
  if (typeof field !== 'string' || !(REVISE_TARGET_FIELDS as readonly string[]).includes(field)) {
    return { ok: false, error: `target.field must be one of ${REVISE_TARGET_FIELDS.join(', ')}` };
  }
  const f = field as DeckReviseTargetField;
  let index: number | undefined;
  if (raw.index !== undefined && raw.index !== null) {
    if (typeof raw.index !== 'number' || !Number.isInteger(raw.index) || raw.index < 0) {
      return { ok: false, error: 'target.index must be a whole number, 0 or more' };
    }
    if (f !== 'bullets' && f !== 'columns') return { ok: false, error: `target.index applies only to bullets and columns, not ${f}` };
    index = raw.index;
  }

  if (f === 'subtitle') {
    // The deck's own field. A slideId alongside it is harmless (the editor
    // sends the selected slide); it does not narrow anything.
    return { ok: true, target: { field: f } };
  }
  if (!slideId) return { ok: false, error: `target.field '${f}' is a slide's field — name the slide with slideId` };
  const slide = spec.slides.find((candidate) => candidate.id === slideId);
  if (!slide) return { ok: false, error: 'slideId does not name a slide in this deck' };

  const layout = LAYOUT_OF_FIELD[f];
  if (!ANY_LAYOUT_FIELDS.has(f) && layout && slide.layout !== layout) {
    return { ok: false, error: `slide '${slide.id}' is a '${slide.layout}' slide; only a '${layout}' slide has ${f}` };
  }
  if (f === 'bullets' && index !== undefined) {
    const count = slide.bullets?.length ?? 0;
    if (index >= count) return { ok: false, error: `slide '${slide.id}' has ${count} bullet${count === 1 ? '' : 's'}; target.index ${index} is not one of them` };
  }
  if (f === 'columns' && index !== undefined && index > 1) {
    return { ok: false, error: 'target.index for columns is 0 (left) or 1 (right)' };
  }
  return { ok: true, target: { field: f, ...(index !== undefined ? { index } : {}) } };
}

/** How a target reads in a prompt, a log line or an event: "bullets[2]", "columns[1]", "notes". */
export function describeReviseTarget(target: DeckReviseTarget): string {
  return target.index === undefined ? target.field : `${target.field}[${target.index}]`;
}
