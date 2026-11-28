// The graphics library: shapes, patterns, dividers, badges, arrows and spot
// illustrations a slide can place, drawn as path elements tinted from the
// theme. Every graphic is authored on its own view box and scaled to the frame
// it is given; PowerPoint gets native custom geometry named `Graphic <name>`.

import { parsePath, transformPath } from './path';
import { mixHex } from './rules';
import { STAGE_HEIGHT, STAGE_WIDTH, type Frame, type PathElement, type SceneElement, type TextElement } from './scene';
import { contrastRatio, relativeLuminance, type DeckThemeColors } from './themes';

export type DeckGraphicCategory = 'shape' | 'pattern' | 'divider' | 'badge' | 'arrow' | 'illustration';
export const GRAPHIC_CATEGORIES: readonly DeckGraphicCategory[] = ['shape', 'pattern', 'divider', 'badge', 'arrow', 'illustration'];

/** Theme colour roles a graphic part is painted in (see `graphicTones`). */
export type GraphicTone = 'accent' | 'soft' | 'deep' | 'ink' | 'surface' | 'accentInk';

interface Part { d: string; tone: GraphicTone; stroke?: number; opacity?: number }
interface GraphicDef {
  label: string;
  category: DeckGraphicCategory;
  keywords: readonly string[];
  /** The authoring box; the graphic scales to fit its frame (patterns tile instead). */
  box: readonly [number, number];
  parts?: readonly Part[];
  /** Patterns are generated for the frame they fill. */
  pattern?: 'dots' | 'grid' | 'diagonals';
}

const circle = (cx: number, cy: number, r: number): string => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const ellipseD = (cx: number, cy: number, rx: number, ry: number): string => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
const star = (cx: number, cy: number, outer: number, inner: number, points: number): string => {
  const pts = Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points - Math.PI / 2;
    return `${Math.round((cx + r * Math.cos(a)) * 100) / 100} ${Math.round((cy + r * Math.sin(a)) * 100) / 100}`;
  });
  return `M${pts.join('L')}Z`;
};

export const GRAPHICS = {
  // Shapes
  'blob': { label: 'Blob', category: 'shape', keywords: ['organic', 'soft', 'playful'], box: [100, 100], parts: [{ d: 'M62 6C82 10 96 30 92 52C88 76 70 94 46 92C22 90 6 72 8 48C10 24 38 2 62 6Z', tone: 'soft' }] },
  'blob-pair': { label: 'Blob pair', category: 'shape', keywords: ['organic', 'layered', 'playful'], box: [100, 100], parts: [
    { d: 'M54 4C76 4 98 22 94 46C90 68 96 86 72 94C50 100 30 90 16 74C2 58 4 34 18 20C28 10 40 4 54 4Z', tone: 'soft' },
    { d: 'M70 30C84 34 90 50 84 64C78 78 62 82 50 74C38 66 40 48 48 38C54 30 62 28 70 30Z', tone: 'accent', opacity: 0.5 },
  ] },
  'wave': { label: 'Wave', category: 'shape', keywords: ['flow', 'band', 'footer'], box: [100, 30], parts: [{ d: 'M0 14C16 4 34 4 50 14C66 24 84 24 100 14V30H0Z', tone: 'soft' }] },
  'waves': { label: 'Layered waves', category: 'shape', keywords: ['flow', 'band', 'depth'], box: [100, 30], parts: [
    { d: 'M0 10C18 2 32 2 50 10C68 18 82 18 100 8V30H0Z', tone: 'soft' },
    { d: 'M0 18C20 10 36 12 54 20C70 27 86 26 100 18V30H0Z', tone: 'accent', opacity: 0.45 },
  ] },
  'corner-rings': { label: 'Corner rings', category: 'shape', keywords: ['ornament', 'corner', 'circles'], box: [100, 100], parts: [
    { d: circle(58, 42, 18), tone: 'accent', stroke: 2.5 },
    { d: circle(58, 42, 30), tone: 'accent', stroke: 1.5, opacity: 0.6 },
    { d: circle(58, 42, 40), tone: 'accent', stroke: 1, opacity: 0.35 },
  ] },
  'corner-arcs': { label: 'Corner arcs', category: 'shape', keywords: ['ornament', 'corner', 'quarter'], box: [100, 100], parts: [
    { d: 'M100 0V60A60 60 0 0 1 40 0Z', tone: 'soft' },
    { d: 'M20 0A80 80 0 0 0 100 80', tone: 'accent', stroke: 2 },
  ] },
  'corner-bracket': { label: 'Corner bracket', category: 'shape', keywords: ['ornament', 'editorial', 'frame'], box: [100, 100], parts: [
    { d: 'M40 14H86V60', tone: 'accent', stroke: 2.5 },
    { d: 'M70 24h6v6h-6Z', tone: 'accent' },
  ] },
  'half-circle': { label: 'Half circle', category: 'shape', keywords: ['geometric', 'sun', 'arch'], box: [100, 50], parts: [{ d: 'M0 50A50 50 0 0 1 100 50Z', tone: 'soft' }] },
  'squiggle': { label: 'Squiggle', category: 'shape', keywords: ['playful', 'line', 'energy'], box: [100, 40], parts: [{ d: 'M4 20C12 6 20 6 28 20S44 34 52 20S68 6 76 20S92 34 96 20', tone: 'accent', stroke: 3 }] },
  'confetti': { label: 'Confetti', category: 'shape', keywords: ['celebrate', 'playful', 'launch'], box: [100, 100], parts: [
    { d: circle(16, 20, 6), tone: 'accent' }, { d: 'M66 6l14 6-10 10Z', tone: 'deep' }, { d: 'M38 38h12v12H38Z', tone: 'soft' },
    { d: circle(86, 52, 7), tone: 'soft' }, { d: 'M18 68l16 3-6 12Z', tone: 'accent' }, { d: 'M58 76h16v6H58Z', tone: 'deep' },
    { d: circle(52, 16, 5), tone: 'deep' }, { d: 'M82 84l10 8-12 4Z', tone: 'accent' }, { d: circle(10, 92, 5), tone: 'soft' },
  ] },
  // Patterns
  'dots': { label: 'Dot grid', category: 'pattern', keywords: ['texture', 'grid', 'halftone'], box: [1, 1], pattern: 'dots' },
  'grid': { label: 'Line grid', category: 'pattern', keywords: ['texture', 'blueprint', 'graph paper'], box: [1, 1], pattern: 'grid' },
  'diagonals': { label: 'Diagonal lines', category: 'pattern', keywords: ['texture', 'stripes', 'hatch'], box: [1, 1], pattern: 'diagonals' },
  // Dividers
  'divider-dot': { label: 'Divider with a dot', category: 'divider', keywords: ['rule', 'separator'], box: [200, 12], parts: [{ d: 'M0 6H88M112 6H200', tone: 'accent', stroke: 1.5 }, { d: circle(100, 6, 4), tone: 'accent' }] },
  'divider-wave': { label: 'Wavy divider', category: 'divider', keywords: ['rule', 'separator', 'playful'], box: [200, 12], parts: [{ d: 'M0 6C12 0 24 0 36 6S60 12 72 6S96 0 108 6S132 12 144 6S168 0 180 6S196 10 200 6', tone: 'accent', stroke: 2 }] },
  'divider-dashes': { label: 'Dashed divider', category: 'divider', keywords: ['rule', 'separator', 'dashes'], box: [200, 12], parts: [{ d: Array.from({ length: 8 }, (_, i) => `M${i * 26} 6H${i * 26 + 16}`).join(''), tone: 'accent', stroke: 2.5 }] },
  // Badges and tags
  'badge-pill': { label: 'Pill badge', category: 'badge', keywords: ['label', 'chip', 'status'], box: [100, 36], parts: [{ d: 'M18 0H82A18 18 0 0 1 82 36H18A18 18 0 0 1 18 0Z', tone: 'soft' }] },
  'badge-seal': { label: 'Seal', category: 'badge', keywords: ['award', 'quality', 'stamp', 'new'], box: [100, 100], parts: [{ d: star(50, 50, 48, 40, 16), tone: 'accent' }, { d: circle(50, 50, 30), tone: 'accentInk', stroke: 2, opacity: 0.8 }] },
  'badge-ribbon': { label: 'Ribbon banner', category: 'badge', keywords: ['banner', 'label', 'award'], box: [100, 40], parts: [{ d: 'M0 4H100L90 20L100 36H0L10 20Z', tone: 'accent' }] },
  'tag': { label: 'Tag', category: 'badge', keywords: ['price', 'label', 'category'], box: [100, 50], parts: [{ d: 'M6 4H70L94 25L70 46H6Z', tone: 'soft' }, { d: circle(70, 25, 5), tone: 'accent' }] },
  // Arrows and connectors
  'arrow-straight': { label: 'Straight arrow', category: 'arrow', keywords: ['next', 'direction', 'flow'], box: [100, 40], parts: [{ d: 'M4 20H90M76 8L92 20L76 32', tone: 'accent', stroke: 3 }] },
  'arrow-curved': { label: 'Curved arrow', category: 'arrow', keywords: ['callout', 'pointer', 'flow'], box: [100, 70], parts: [{ d: 'M8 62C22 18 62 10 88 40M74 38L89 42L90 27', tone: 'accent', stroke: 3 }] },
  'arrow-loop': { label: 'Loop arrow', category: 'arrow', keywords: ['cycle', 'iterate', 'feedback'], box: [100, 70], parts: [{ d: 'M6 56C30 56 40 46 44 30C48 12 70 10 72 28C74 44 56 48 50 36C44 22 64 10 94 20M82 10L95 20L84 31', tone: 'accent', stroke: 3 }] },
  'connector-elbow': { label: 'Elbow connector', category: 'arrow', keywords: ['link', 'connector', 'flow'], box: [100, 60], parts: [{ d: 'M10 10H50V50H86M76 40L88 50L76 60', tone: 'accent', stroke: 2.5 }, { d: circle(10, 10, 5), tone: 'accent' }] },
  // Spot illustrations
  'growth': { label: 'Growth', category: 'illustration', keywords: ['revenue', 'chart', 'up', 'results'], box: [100, 100], parts: [
    { d: circle(50, 50, 48), tone: 'soft' },
    { d: 'M18 68h12v16H18ZM36 56h12v28H36ZM54 44h12v40H54Z', tone: 'deep' },
    { d: 'M72 30h12v54H72Z', tone: 'accent' },
    { d: 'M16 54L38 38L54 44L80 18M68 18H80V30', tone: 'ink', stroke: 3 },
  ] },
  'team': { label: 'Team', category: 'illustration', keywords: ['people', 'group', 'collaboration'], box: [100, 100], parts: [
    { d: circle(50, 50, 48), tone: 'soft' },
    { d: `${circle(27, 46, 8)}M12 80C12 68 19 62 27 62C35 62 42 68 42 80Z${circle(73, 46, 8)}M58 80C58 68 65 62 73 62C81 62 88 68 88 80Z`, tone: 'deep' },
    { d: `${circle(50, 38, 11)}M30 82C30 64 40 56 50 56C60 56 70 64 70 82Z`, tone: 'accent' },
  ] },
  'security': { label: 'Security', category: 'illustration', keywords: ['shield', 'trust', 'compliance', 'safe'], box: [100, 100], parts: [
    { d: circle(50, 50, 48), tone: 'soft' },
    { d: 'M50 12L80 24V46C80 66 68 80 50 88C32 80 20 66 20 46V24Z', tone: 'accent' },
    { d: 'M36 50L46 60L66 38', tone: 'accentInk', stroke: 5 },
  ] },
  // Milestone flags on stems over a baseline: drawn bold enough to read at the 72 pt a title decoration gets.
  'timeline': { label: 'Timeline', category: 'illustration', keywords: ['roadmap', 'schedule', 'milestones'], box: [100, 100], parts: [
    { d: circle(50, 50, 48), tone: 'soft' },
    { d: 'M14 66H86', tone: 'ink', stroke: 4 },
    { d: 'M26 66V30M50 66V22M74 66V36', tone: 'deep', stroke: 3 },
    { d: 'M26 30h18l-5 6 5 6H26ZM50 22h18l-5 6 5 6H50ZM74 36h14l-4 5 4 5H74Z', tone: 'accent' },
    { d: `${circle(26, 66, 6)}${circle(74, 66, 6)}`, tone: 'deep' },
    { d: circle(50, 66, 8), tone: 'accent' },
  ] },
  'target': { label: 'Target', category: 'illustration', keywords: ['goal', 'aim', 'objective', 'focus'], box: [100, 100], parts: [
    { d: circle(50, 50, 44), tone: 'soft' },
    { d: circle(50, 50, 32), tone: 'accent' },
    { d: circle(50, 50, 20), tone: 'surface' },
    { d: circle(50, 50, 9), tone: 'deep' },
    { d: 'M50 50L86 14M76 12L86 14L88 24', tone: 'ink', stroke: 3.5 },
  ] },
  'rocket': { label: 'Rocket', category: 'illustration', keywords: ['launch', 'startup', 'speed', 'growth'], box: [100, 100], parts: [
    { d: circle(50, 50, 48), tone: 'soft' },
    { d: 'M42 68C42 78 50 90 50 90C50 90 58 78 58 68Z', tone: 'deep' },
    { d: 'M36 50L22 70L36 66ZM64 50L78 70L64 66Z', tone: 'deep' },
    { d: 'M50 10C64 22 68 40 65 66H35C32 40 36 22 50 10Z', tone: 'accent' },
    { d: circle(50, 38, 7), tone: 'surface' },
  ] },
  'idea': { label: 'Idea', category: 'illustration', keywords: ['lightbulb', 'insight', 'innovation'], box: [100, 100], parts: [
    { d: circle(50, 50, 48), tone: 'soft' },
    { d: 'M50 14C35 14 25 25 25 39C25 50 32 56 37 63V70H63V63C68 56 75 50 75 39C75 25 65 14 50 14Z', tone: 'accent' },
    { d: 'M38 74h24v6H38ZM42 83h16v5H42Z', tone: 'deep' },
    { d: 'M43 40C43 34 47 30 52 30', tone: 'accentInk', stroke: 3, opacity: 0.8 },
  ] },
  'globe': { label: 'Globe', category: 'illustration', keywords: ['world', 'global', 'international', 'network'], box: [100, 100], parts: [
    { d: circle(50, 50, 48), tone: 'soft' },
    { d: circle(50, 50, 36), tone: 'accent' },
    { d: `${ellipseD(50, 50, 15, 36)}M14 50H86M20 32H80M20 68H80M50 14V86`, tone: 'accentInk', stroke: 2, opacity: 0.85 },
  ] },
} as const satisfies Record<string, GraphicDef>;

export type DeckGraphicName = keyof typeof GRAPHICS;
export const GRAPHIC_NAMES = Object.keys(GRAPHICS) as DeckGraphicName[];
export const isGraphicName = (name: unknown): name is DeckGraphicName => typeof name === 'string' && Object.prototype.hasOwnProperty.call(GRAPHICS, name);

/** Every graphic with a label, a category and search keywords, like `ICON_CATALOGUE`. */
export const GRAPHICS_CATALOGUE: ReadonlyArray<{ name: DeckGraphicName; label: string; category: DeckGraphicCategory; keywords: readonly string[] }> =
  GRAPHIC_NAMES.map((name) => ({ name, label: GRAPHICS[name].label, category: GRAPHICS[name].category, keywords: GRAPHICS[name].keywords }));

/**
 * The theme colours a graphic is tinted with, for a graphic sitting on `on`.
 * On a dark field the accent may not read, so tones move toward white.
 */
export function graphicTones(c: DeckThemeColors, on: string): Record<GraphicTone, string> {
  const dark = relativeLuminance(on) < 0.3;
  const accent = contrastRatio(c.accent, on) >= 1.6 ? c.accent : (dark ? '#FFFFFF' : c.text);
  return {
    accent,
    soft: mixHex(accent, on, dark ? 0.7 : 0.8),
    deep: mixHex(accent, dark ? '#FFFFFF' : '#000000', 0.3),
    ink: dark ? '#FFFFFF' : c.text,
    surface: on,
    accentInk: contrastRatio(c.accentInk, accent) >= 3 ? c.accentInk : (dark ? '#111111' : '#FFFFFF'),
  };
}

function patternD(kind: 'dots' | 'grid' | 'diagonals', f: Frame, step: number): string {
  const out: string[] = [];
  if (kind === 'dots') {
    const r = step * 0.09;
    for (let y = f.y + step / 2; y < f.y + f.h; y += step) for (let x = f.x + step / 2; x < f.x + f.w; x += step) out.push(circle(Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(r * 100) / 100));
  } else if (kind === 'grid') {
    for (let x = f.x; x <= f.x + f.w + 0.01; x += step) out.push(`M${x} ${f.y}V${f.y + f.h}`);
    for (let y = f.y; y <= f.y + f.h + 0.01; y += step) out.push(`M${f.x} ${y}H${f.x + f.w}`);
  } else {
    // Lines at 45 degrees, clipped to the frame by hand (no clip paths in custom geometry).
    for (let k = -f.h; k < f.w; k += step) {
      const x1 = f.x + Math.max(k, 0);
      const y1 = f.y + f.h - Math.max(-k, 0);
      const len = Math.min(f.w - Math.max(k, 0), f.h - Math.max(-k, 0));
      if (len <= 0.5) continue;
      out.push(`M${Math.round(x1 * 100) / 100} ${Math.round(y1 * 100) / 100}l${Math.round(len * 100) / 100} ${-Math.round(len * 100) / 100}`);
    }
  }
  return out.join('');
}

export interface GraphicOptions {
  /** The colour the graphic sits on (sets the tones); default the theme background. */
  on?: string;
  /** Multiplies every part's opacity (decorations behind content use well under 1). */
  opacity?: number;
  /** `contain` keeps the aspect ratio centred in the frame (default); `stretch` fills it. */
  fit?: 'contain' | 'stretch';
  /** Pattern spacing in points (default 18). */
  step?: number;
}

/** The path elements of `name` placed in `frame`, tinted from `colors`. */
export function graphicElements(name: DeckGraphicName, frame: Frame, colors: DeckThemeColors, o: GraphicOptions = {}): PathElement[] {
  const def: GraphicDef = GRAPHICS[name];
  const tones = graphicTones(colors, o.on ?? colors.background);
  const k = o.opacity ?? 1;
  const r = (v: number): number => Math.round(v * 100) / 100;
  if (def.pattern) {
    const step = o.step ?? 18;
    const cmds = parsePath(patternD(def.pattern, frame, step));
    const fill = def.pattern === 'dots';
    return [{
      kind: 'path', x: r(frame.x), y: r(frame.y), w: r(frame.w), h: r(frame.h), commands: cmds,
      fill: fill ? tones.accent : null, stroke: fill ? null : { color: tones.accent, width: 1 },
      graphic: name, ...(k < 1 ? { opacity: r(k) } : {}),
    }];
  }
  const [bw, bh] = def.box;
  const stretch = o.fit === 'stretch';
  const sx = stretch ? frame.w / bw : Math.min(frame.w / bw, frame.h / bh);
  const sy = stretch ? frame.h / bh : sx;
  const w = bw * sx;
  const h = bh * sy;
  const x = frame.x + (frame.w - w) / 2;
  const y = frame.y + (frame.h - h) / 2;
  return (def.parts ?? []).map((p) => {
    const opacity = (p.opacity ?? 1) * k;
    const color = tones[p.tone];
    return {
      kind: 'path' as const, x: r(x), y: r(y), w: r(w), h: r(h),
      commands: transformPath(parsePath(p.d), sx, x, y, sy),
      fill: p.stroke ? null : color,
      stroke: p.stroke ? { color, width: r(Math.max(0.75, p.stroke * Math.min(sx, sy))) } : null,
      graphic: name,
      ...(opacity < 1 ? { opacity: r(opacity) } : {}),
    };
  });
}

const svgAttr = (v: string): string => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export interface GraphicSvgOptions {
  /** The colour the graphic sits on (sets the tones, and the backdrop when `background` is true); default `colors.background`. */
  on?: string;
  /** Paint a rect in `on` behind the graphic (default false: transparent). */
  background?: boolean;
  /** Pattern spacing in authoring units (default 18). */
  step?: number;
}

/**
 * A small standalone SVG of `name`, tinted from `colors`, for picker tiles and
 * thumbnails. The string is `<svg xmlns=... viewBox="0 0 W H">...</svg>` in the
 * graphic's authoring box (patterns tile that box), with no width or height, so
 * it scales to whatever box the host gives it. Only the four colours the tones
 * use are read. Browser-safe; the output is the same parts `graphicElements` paints.
 */
export function graphicSvg(name: DeckGraphicName, colors: Pick<DeckThemeColors, 'background' | 'text' | 'accent' | 'accentInk'>, o: GraphicSvgOptions = {}): string {
  if (!isGraphicName(name)) throw new Error(`not a graphic: '${String(name)}'`);
  const def: GraphicDef = GRAPHICS[name];
  const on = o.on ?? colors.background;
  const tones = graphicTones(colors as DeckThemeColors, on);
  const [bw, bh] = def.box;
  const body: string[] = [];
  if (o.background) body.push(`<rect width="${bw}" height="${bh}" fill="${svgAttr(on)}"/>`);
  if (def.pattern) {
    const d = patternD(def.pattern, { x: 0, y: 0, w: bw, h: bh }, o.step ?? 18);
    body.push(def.pattern === 'dots' ? `<path d="${d}" fill="${svgAttr(tones.accent)}"/>` : `<path d="${d}" fill="none" stroke="${svgAttr(tones.accent)}" stroke-width="1"/>`);
  }
  for (const p of def.parts ?? []) {
    const color = svgAttr(tones[p.tone]);
    const paint = p.stroke ? `fill="none" stroke="${color}" stroke-width="${p.stroke}" stroke-linecap="round" stroke-linejoin="round"` : `fill="${color}"`;
    body.push(`<path d="${p.d}" ${paint}${p.opacity !== undefined && p.opacity < 1 ? ` opacity="${p.opacity}"` : ''}/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bw} ${bh}" role="img" aria-label="${svgAttr(def.label)}">${body.join('')}</svg>`;
}

// ---------------------------------------------------------------------------
// Decorations: a graphic placed on a slide, by the slide or by the style's motif
// ---------------------------------------------------------------------------

export type DecorationPlacement = 'corner' | 'background' | 'title';

/** Where a graphic goes when the slide names it without a placement. */
export function defaultPlacement(name: DeckGraphicName): DecorationPlacement {
  const def: GraphicDef = GRAPHICS[name];
  if (def.pattern || name === 'wave' || name === 'waves') return 'background';
  if (def.category === 'shape') return 'corner';
  return 'title';
}

/** Corner shapes drawn bleeding off the slide's top-right edge; every other corner graphic stays inside the stage. */
export const CORNER_BLEEDS: ReadonlySet<DeckGraphicName> = new Set<DeckGraphicName>(['blob', 'blob-pair', 'corner-rings', 'corner-arcs', 'half-circle']);

const COVER_LAYOUTS = new Set(['title', 'section', 'closing']);
/** Layouts a photograph fills: no motif by default (a slide may still name one). */
const PHOTO_LAYOUTS = new Set(['image', 'image-full', 'image-text']);

/** The decoration a slide gets: its own, none, or its style's motif for its kind of slide. */
export function decorationOf(
  slide: { layout: string; decoration?: { graphic: DeckGraphicName; placement?: DecorationPlacement } | 'none' },
  motif: { cover: { graphic: DeckGraphicName; placement: DecorationPlacement } | 'none'; content: { graphic: DeckGraphicName; placement: DecorationPlacement } | 'none' },
): { graphic: DeckGraphicName; placement: DecorationPlacement } | null {
  if (slide.decoration === 'none') return null;
  if (slide.decoration) return { graphic: slide.decoration.graphic, placement: slide.decoration.placement ?? defaultPlacement(slide.decoration.graphic) };
  if (PHOTO_LAYOUTS.has(slide.layout)) return null;
  const m = COVER_LAYOUTS.has(slide.layout) ? motif.cover : motif.content;
  return m === 'none' ? null : m;
}

/**
 * Puts the decoration's paths into a laid-out slide, behind everything but a
 * full-bleed field or photograph. `title` placement needs room right of the
 * title's longest line and is skipped (returns false) when there is none.
 */
export function placeDecoration(o: {
  elements: SceneElement[]; background: string; colors: DeckThemeColors; margin: number;
  decoration: { graphic: DeckGraphicName; placement: DecorationPlacement };
}): boolean {
  const W = STAGE_WIDTH;
  const H = STAGE_HEIGHT;
  const { graphic, placement } = o.decoration;
  const def: GraphicDef = GRAPHICS[graphic];
  let at = 0;
  let on = o.background;
  while (at < o.elements.length) {
    const e = o.elements[at]!;
    const bleed = (e.kind === 'rect' || e.kind === 'image') && e.x <= 0.5 && e.y <= 0.5 && e.w >= W - 1 && e.h >= H - 1;
    if (!bleed) break;
    if (e.kind === 'rect' && e.fill) on = e.fill;
    at += 1;
  }
  let frame: Frame;
  let opacity = 1;
  let fit: 'contain' | 'stretch' = 'contain';
  if (placement === 'background') {
    if (def.pattern) { frame = { x: 0, y: 0, w: W, h: H }; opacity = 0.12; }
    else if (def.box[0] > def.box[1] * 2) { frame = { x: 0, y: H - 96, w: W, h: 96 }; fit = 'stretch'; opacity = 0.7; }
    else { frame = { x: W * 0.45, y: -H * 0.1, w: W * 0.7, h: H * 1.2 }; opacity = 0.35; }
  } else if (placement === 'corner') {
    if (def.pattern) { frame = { x: W - 168, y: 0, w: 168, h: 120 }; opacity = 0.35; }
    else if (def.category === 'illustration') frame = { x: W - o.margin - 96, y: 20, w: 96, h: 96 };
    // The bracket frames the corner from inside, so it must not bleed.
    else if (graphic === 'corner-bracket') frame = { x: W - 24 - 104, y: 8, w: 104, h: 104 };
    // One continuous shape may bleed off the corner (it reads as cropped on purpose); scattered pieces
    // (confetti, a squiggle) would be cut mid-piece, so they sit inside the stage.
    else if (CORNER_BLEEDS.has(graphic)) frame = { x: W - 150, y: -34, w: 184, h: 184 };
    else frame = { x: W - 24 - 150, y: 16, w: 150, h: 150 };
  } else {
    const title = o.elements.find((e): e is TextElement => e.kind === 'text' && e.role === 'title');
    if (!title) return false;
    const size = def.category === 'illustration' || def.category === 'badge' ? 72 : 56;
    const [bw, bh] = def.box;
    const w = bw >= bh ? size * Math.min(bw / bh, 2.4) : size;
    const h = bw >= bh ? w * (bh / bw) : size;
    const longest = Math.max(...title.paragraphs.flatMap((p) => p.lines.map((l) => l.dx + l.width)));
    const right = W - o.margin;
    if (title.x + longest + 24 + w > right) return false;
    const first = title.paragraphs[0]?.lines[0]?.baseline ?? title.size;
    const last = title.paragraphs[title.paragraphs.length - 1]?.lines.slice(-1)[0]?.baseline ?? first;
    const mid = title.y + (first - title.size * 0.7 + last) / 2;
    frame = { x: right - w, y: Math.max(8, mid - h / 2), w, h };
  }
  if (placement === 'corner') {
    // A panel drawn over the corner (an editorial cover's side panel) would hide the ornament: go above it, tinted for it.
    const cx = Math.min(frame.x + frame.w / 2, W - 30);
    const cy = Math.max(frame.y + frame.h / 2, 30);
    for (let i = o.elements.length - 1; i >= at; i -= 1) {
      const e = o.elements[i]!;
      if (e.kind === 'rect' && e.fill && cx >= e.x && cx <= e.x + e.w && cy >= e.y && cy <= e.y + e.h) { at = i + 1; on = e.fill; break; }
    }
  }
  o.elements.splice(at, 0, ...graphicElements(graphic, frame, o.colors, { on, opacity, fit }));
  return true;
}
