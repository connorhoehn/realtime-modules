// Editable regions: where each spec field sits on a laid-out slide, so a host
// can let a person click a title, a card's text, an icon or a figure on the
// slide and edit it in place.
//
// Layout marks every element that paints spec content with `bind: { path, kind }`
// (a list element marks each paragraph instead). `editableRegions(scene)` turns
// those marks into one hit box per field, in reading order. `getAtPath`,
// `setAtPath` and `setInDeck` read and write the field a path names, so a host
// and a server agree on what an edit touches.
//
// Path grammar. A path names a field of one DeckSpec slide:
//
//   path    = name ( '.' name | '[' index ']' )*
//   name    = [a-zA-Z]+          index = 0 | [1-9][0-9]*
//
// e.g. `title`, `eyebrow`, `bullets[2]`, `columns[1][0]`, `items[1].title`,
// `items[1].icon`, `figures[0].value`, `matrix.quadrants[3].text`,
// `matrix.x[0]`, `people[2].name`, `funnel[1].value`, `table.rows[0][2]`,
// `comparison.left.points[1]`, `closing.nextSteps[0]`, `quote.by`, `chart`,
// `image`, `decoration`. One prefix leaves the slide: `deck.subtitle` is the
// deck's subtitle, painted on the cover. `notes`, `sources`, `id` and `layout`
// are never paths. `EDITABLE_PATHS` lists, per layout, the paths that layout
// paints (`[]` stands for any index).
//
// Units: every box is in the stage's units, points on the 960 x 540 stage
// (`DeckLayout.stage`, `STAGE_WIDTH` x `STAGE_HEIGHT`), origin top left.
//
// Browser-safe: no Node builtins.

import { plainText, type DeckSlide, type DeckSpec, type SlideLayout } from '../DeckSpec';
import { isIconName } from './icons';
import { STAGE_HEIGHT, STAGE_WIDTH, type Bind, type BindKind, type Frame, type Scene, type SceneElement, type TextElement } from './scene';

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
export const REGION_PAD = 4;

const COMMON = ['title', 'eyebrow', 'decoration'];
const FIGURE = ['figures[].icon', 'figures[].delta', 'figures[].value', 'figures[].label', 'figures[].context'];
const ITEMS = ['items[].icon', 'items[].title', 'items[].text'];
const SIDE = (s: string) => [`comparison.${s}.icon`, `comparison.${s}.title`, `comparison.${s}.points[]`];

/** The paths each layout paints, beyond `title`, `eyebrow` and `decoration` (every layout). `[]` is any index. */
export const EDITABLE_PATHS: Record<SlideLayout, readonly string[]> = {
  title: [...COMMON, 'deck.subtitle', 'bullets[]'],
  section: [...COMMON, 'bullets[]'],
  bullets: [...COMMON, 'bullets[]'],
  'two-column': [...COMMON, 'columns[][]'],
  chart: [...COMMON, 'chart', 'bullets[]'],
  quote: [...COMMON, 'quote.text', 'quote.by'],
  'big-quote': [...COMMON, 'quote.text', 'quote.by'],
  image: [...COMMON, 'image', 'image.alt'],
  'key-figures': [...COMMON, ...FIGURE],
  table: [...COMMON, 'table.header[]', 'table.rows[][]'],
  comparison: [...COMMON, ...SIDE('left'), ...SIDE('right'), 'comparison.verdict'],
  timeline: [...COMMON, 'timeline[].date', 'timeline[].label', 'timeline[].detail'],
  agenda: [...COMMON, 'agenda.items[]'],
  closing: [...COMMON, 'closing.line', 'closing.nextSteps[]', 'closing.contact'],
  process: [...COMMON, ...ITEMS],
  cards: [...COMMON, ...ITEMS],
  matrix: [...COMMON, 'matrix.quadrants[].icon', 'matrix.quadrants[].title', 'matrix.quadrants[].text', 'matrix.x[]', 'matrix.y[]'],
  'big-number': [...COMMON, ...FIGURE.filter((p) => !p.endsWith('.icon')), 'bullets[]'],
  'image-text': [...COMMON, 'image', 'bullets[]'],
  'image-full': [...COMMON, 'image', 'bullets[]'],
  people: [...COMMON, 'people[].name', 'people[].role', 'people[].detail', 'people[].assetId'],
  funnel: [...COMMON, 'funnel[].value', 'funnel[].label', 'funnel[].detail'],
  kpi: [...COMMON, 'figures[].label', 'figures[].value', 'figures[].delta', 'figures[].context', 'chart'],
};

/** What a path's field holds. */
export function pathKind(path: string): BindKind {
  const t = template(path);
  if (t === 'title' || t === 'bullets[]') return 'runs';
  if (t.endsWith('.icon')) return 'icon';
  if (t === 'figures[].value') return 'figure';
  if (t === 'chart') return 'chart';
  if (t === 'image' || t === 'people[].assetId') return 'image';
  if (t === 'decoration') return 'graphic';
  return 'text';
}

type Segment = string | number;
const PATH_RE = /^[a-zA-Z]+(?:\.[a-zA-Z]+|\[(?:0|[1-9]\d*)\])*$/;

/** Splits a path into names and indices; throws on a path outside the grammar. */
export function parseFieldPath(path: string): Segment[] {
  if (typeof path !== 'string' || !PATH_RE.test(path)) throw new Error(`not a slide path: '${String(path)}'`);
  const out: Segment[] = [];
  for (const m of path.matchAll(/([a-zA-Z]+)|\[(\d+)\]/g)) out.push(m[1] ?? Number(m[2]));
  return out;
}

const template = (path: string): string => path.replace(/\[\d+\]/g, '[]');

/** True when `path` is in the grammar and `layout` paints it. */
export function isEditablePath(layout: SlideLayout, path: string): boolean {
  if (typeof path !== 'string' || !PATH_RE.test(path)) return false;
  return EDITABLE_PATHS[layout]?.includes(template(path)) ?? false;
}

/** The field `path` names on `slide` (`deck.subtitle` reads `spec`); undefined when absent. Throws on a malformed path. */
export function getAtPath(slide: DeckSlide, path: string, spec?: DeckSpec): unknown {
  const segs = parseFieldPath(path);
  if (segs[0] === 'deck') return segs.length === 2 && segs[1] === 'subtitle' ? spec?.subtitle : undefined;
  let at: unknown = slide;
  for (const s of segs) {
    if (at === null || typeof at !== 'object') return undefined;
    at = (at as Record<string | number, unknown>)[s];
  }
  return at;
}

function checkValue(path: string, value: unknown): void {
  const kind = pathKind(path);
  const bad = (what: string) => new Error(`${path}: expected ${what}`);
  if (kind === 'runs') {
    if (typeof value === 'string') return;
    if (Array.isArray(value) && value.every((r) => r && typeof r === 'object' && typeof (r as { text?: unknown }).text === 'string')) return;
    throw bad('a string or text runs');
  }
  if (kind === 'icon') { if (value === undefined || (typeof value === 'string' && isIconName(value))) return; throw bad('an icon name, or undefined to remove it'); }
  if (kind === 'text' || kind === 'figure') { if (typeof value === 'string' || (value === undefined && !/\]$/.test(path))) return; throw bad('a string'); }
  if (value !== undefined && (value === null || typeof value !== 'object') && !(kind === 'graphic' && value === 'none')) throw bad('an object');
}

/**
 * A copy of `slide` with the field at `path` set to `value` (undefined removes
 * an optional field). Throws when the path is malformed, not painted by the
 * slide's layout, `deck.subtitle` (use `setInDeck`), or when the value is the
 * wrong shape for its kind. The copy is not re-validated: run
 * `validateDeckSpec` on the deck before laying it out.
 */
export function setAtPath(slide: DeckSlide, path: string, value: unknown): DeckSlide {
  const segs = parseFieldPath(path);
  if (segs[0] === 'deck') throw new Error(`${path} is a deck field: use setInDeck`);
  if (!isEditablePath(slide.layout, path)) throw new Error(`${path} is not a field the ${slide.layout} layout paints`);
  checkValue(path, value);
  const write = (node: unknown, i: number): unknown => {
    const key = segs[i]!;
    const last = i === segs.length - 1;
    if (typeof key === 'number') {
      const arr = Array.isArray(node) ? [...node] : [];
      if (key > arr.length) throw new Error(`${path}: index ${key} is past the end (${arr.length})`);
      if (last) { if (value === undefined) throw new Error(`${path}: remove a list entry by setting its list`); arr[key] = value; }
      else arr[key] = write(arr[key], i + 1);
      return arr;
    }
    const obj: Record<string, unknown> = node && typeof node === 'object' && !Array.isArray(node) ? { ...(node as Record<string, unknown>) } : {};
    if (last) { if (value === undefined) delete obj[key]; else obj[key] = value; }
    else obj[key] = write(obj[key], i + 1);
    return obj;
  };
  return write(slide, 0) as DeckSlide;
}

/** A copy of `spec` with the field at `path` of slide `slideId` set (`deck.subtitle` sets the deck's subtitle). */
export function setInDeck(spec: DeckSpec, slideId: string, path: string, value: unknown): DeckSpec {
  if (path === 'deck.subtitle') {
    if (value !== undefined && typeof value !== 'string') throw new Error(`${path}: expected a string`);
    const { subtitle: _s, ...rest } = spec;
    return value === undefined ? rest : { ...rest, subtitle: value };
  }
  const i = spec.slides.findIndex((s) => s.id === slideId);
  if (i < 0) throw new Error(`no slide '${slideId}'`);
  const slides = [...spec.slides];
  slides[i] = setAtPath(slides[i]!, path, value);
  return { ...spec, slides };
}

// ---------------------------------------------------------------------------
// Boxes
// ---------------------------------------------------------------------------

interface Box { x0: number; y0: number; x1: number; y1: number }
const unite = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const ofFrame = (f: Frame): Box => ({ x0: f.x, y0: f.y, x1: f.x + f.w, y1: f.y + f.h });
const ofPoints = (pts: Array<[number, number]>): Box => ({ x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) });

/** The painted extent of some of a text element's paragraphs: each line from a cap above its baseline to a descender below. */
function textBox(e: TextElement, paras: TextElement['paragraphs']): Box | null {
  let box: Box | null = null;
  for (const p of paras) {
    for (const l of p.lines) {
      const x0 = e.x + (p.bullet ? 0 : l.dx);
      const b: Box = { x0, y0: e.y + l.baseline - 0.8 * e.lineHeight, x1: e.x + l.dx + Math.max(l.width, 1), y1: e.y + l.baseline + 0.2 * e.lineHeight };
      box = box ? unite(box, b) : b;
    }
  }
  return box;
}

function elementBox(e: SceneElement): Box {
  switch (e.kind) {
    case 'text': return textBox(e, e.paragraphs) ?? ofFrame(e);
    case 'line': return { x0: Math.min(e.x1, e.x2), y0: Math.min(e.y1, e.y2), x1: Math.max(e.x1, e.x2), y1: Math.max(e.y1, e.y2) };
    case 'circle': return { x0: e.cx - e.r, y0: e.cy - e.r, x1: e.cx + e.r, y1: e.cy + e.r };
    case 'polyline': return ofPoints(e.points);
    default: return ofFrame(e);
  }
}

interface Hit { bind: Bind; box: Box; text?: string; style?: RegionTextStyle }

const WEIGHTS = { regular: 400, bold: 700, italic: 400 } as const;

function textStyle(e: TextElement): RegionTextStyle {
  return {
    fontFamily: e.font.embedded, officeFamily: e.font.office, fontSize: r2(e.size), fontWeight: WEIGHTS[e.style],
    ...(e.style === 'italic' ? { italic: true } : {}),
    color: e.color, align: e.align, lineHeight: r2(e.lineHeight),
    ...(e.letterSpacing ? { letterSpacing: r2(e.letterSpacing) } : {}),
    ...(e.role === 'eyebrow' ? { uppercase: true } : {}),
  };
}

function hits(e: SceneElement): Hit[] {
  const out: Hit[] = [];
  if (e.kind === 'text') {
    const style = textStyle(e);
    if (e.bind) out.push({ bind: e.bind, box: elementBox(e), text: e.paragraphs.map((p) => p.text).join('\n'), style });
    for (const p of e.paragraphs) {
      const b = p.bind && textBox(e, [p]);
      if (p.bind && b) out.push({ bind: p.bind, box: b, text: p.text, style });
    }
    return out;
  }
  if (e.kind === 'table' && e.bind) {
    // A bound table yields one region per cell: the header row is `table.header[j]`, body rows `table.rows[i][j]`.
    let y = e.y;
    e.rows.forEach((row, i) => {
      let x = e.x;
      row.cells.forEach((cell, j) => {
        const w = e.columns[j] ?? 0;
        const style: RegionTextStyle = {
          fontFamily: e.font.embedded, officeFamily: e.font.office, fontSize: r2(e.fontSize), fontWeight: WEIGHTS[cell.style],
          ...(cell.style === 'italic' ? { italic: true } : {}), color: cell.color, align: 'left', lineHeight: r2(e.fontSize * 1.2),
          ...(row.fill ? { background: row.fill } : {}),
        };
        out.push({ bind: { path: i === 0 ? `${e.bind!.path}.header[${j}]` : `${e.bind!.path}.rows[${i - 1}][${j}]`, kind: 'text' }, box: { x0: x, y0: y, x1: x + w, y1: y + row.height }, text: cell.text, style });
        x += w;
      });
      y += row.height;
    });
    return out;
  }
  if (e.bind) out.push({ bind: e.bind, box: elementBox(e) });
  return out;
}

/** The fields of one card read together: a path's group is everything through its first index (`items[1]`), or a comparison side. */
function groupOf(path: string): string {
  const side = /^comparison\.(left|right)/.exec(path);
  if (side) return side[0];
  const end = path.indexOf(']');
  return end >= 0 ? path.slice(0, end + 1) : path;
}

const overlapY = (a: Box, b: Box) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
const ROW_TOLERANCE = 2;

/** Rows of boxes (a box joins a row it overlaps by half its height or the row's), each row left to right. */
function readingOrder<T extends { box: Box }>(items: T[]): T[] {
  const sorted = [...items].sort((a, b) => a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0);
  const rows: Array<{ box: Box; items: T[] }> = [];
  for (const it of sorted) {
    const row = rows[rows.length - 1];
    const h = it.box.y1 - it.box.y0;
    if (row && overlapY(row.box, it.box) >= 0.5 * Math.min(h, row.box.y1 - row.box.y0) && h > 0) { row.items.push(it); row.box = unite(row.box, it.box); }
    else rows.push({ box: it.box, items: [it] });
  }
  return rows.flatMap((r) => r.items.sort((a, b) => (Math.abs(a.box.x0 - b.box.x0) > ROW_TOLERANCE ? a.box.x0 - b.box.x0 : a.box.y0 - b.box.y0)));
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The solid colour under the point (x, y) when element `i` is painted: the topmost opaque rect before it, else the slide background; null over a photograph. */
function backdropAt(scene: Scene, i: number, x: number, y: number): string | null {
  for (let k = i - 1; k >= 0; k--) {
    const e = scene.elements[k]!;
    if (e.kind !== 'rect' && e.kind !== 'image') continue;
    if (x < e.x || x > e.x + e.w || y < e.y || y > e.y + e.h) continue;
    if (e.kind === 'image') return null;
    if (e.fill && (e.opacity ?? 1) >= 0.9) return e.fill;
  }
  return scene.background;
}

/**
 * One region per bound field of `scene`, in reading order: top to bottom, then
 * left to right, a card's fields together (top to bottom inside the card). A
 * field painted as several elements (a badge's disc and glyph, an image slot)
 * is one region whose box covers them all. Boxes are in stage points, padded
 * by `options.pad` (default 4) and clamped to the stage. The generated Sources
 * slide has no regions.
 */
export function editableRegions(scene: Scene, options: EditableRegionOptions = {}): EditableRegion[] {
  const pad = options.pad ?? REGION_PAD;
  const byPath = new Map<string, { kind: BindKind; box: Box; text?: string; style?: RegionTextStyle }>();
  scene.elements.forEach((e, i) => {
    for (const h of hits(e)) {
      if (h.style) {
        const under = backdropAt(scene, i, (h.box.x0 + h.box.x1) / 2, (h.box.y0 + h.box.y1) / 2);
        if (h.style.background === undefined && under) h.style = { ...h.style, background: under };
      }
      const seen = byPath.get(h.bind.path);
      if (seen) { seen.box = unite(seen.box, h.box); if (seen.text === undefined) seen.text = h.text; if (!seen.style && h.style) seen.style = h.style; }
      else byPath.set(h.bind.path, { kind: h.bind.kind, box: h.box, ...(h.text !== undefined ? { text: h.text } : {}), ...(h.style ? { style: h.style } : {}) });
    }
  });
  const groups = new Map<string, Array<{ path: string; kind: BindKind; box: Box; text?: string; style?: RegionTextStyle }>>();
  for (const [path, r] of byPath) {
    const g = groupOf(path);
    groups.set(g, [...(groups.get(g) ?? []), { path, ...r }]);
  }
  const ordered = readingOrder([...groups.values()].map((members) => ({ box: members.map((m) => m.box).reduce(unite), members })))
    .flatMap((g) => readingOrder(g.members));
  return ordered.map((r) => {
    const x0 = Math.max(0, r.box.x0 - pad);
    const y0 = Math.max(0, r.box.y0 - pad);
    const x1 = Math.min(STAGE_WIDTH, r.box.x1 + pad);
    const y1 = Math.min(STAGE_HEIGHT, r.box.y1 + pad);
    const value = options.slide ? getAtPath(options.slide, r.path, options.spec)
      : r.kind === 'text' || r.kind === 'runs' || r.kind === 'figure' ? r.text : undefined;
    const isText = r.kind === 'text' || r.kind === 'runs' || r.kind === 'figure';
    let text = isText ? r.style : undefined;
    if (text && !text.uppercase && r.text) {
      // A field the layout painted in capitals (a timeline date): the value keeps its case, the slide shows capitals.
      const plain = typeof value === 'string' || Array.isArray(value) ? plainText(value as never) : undefined;
      if (plain && plain !== r.text && plain.toUpperCase() === r.text) text = { ...text, uppercase: true };
    }
    return {
      path: r.path, kind: r.kind, box: { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) },
      ...(value !== undefined ? { value } : {}), ...(text ? { text } : {}),
    };
  });
}

/** A region's field as plain text (`runs` joined), for hosts that edit in a plain text box first. */
export function regionText(region: EditableRegion): string | undefined {
  if (region.kind !== 'text' && region.kind !== 'runs' && region.kind !== 'figure') return undefined;
  const v = region.value;
  return typeof v === 'string' || Array.isArray(v) ? plainText(v as never) : undefined;
}
