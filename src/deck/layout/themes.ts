// A deck theme as data: colour roles, a type scale, a font pair, a logo, rule
// and corner styles, and the footer. Pure and browser-safe.
//
// The three built-in themes carry exactly the values the old palette had, so a
// deck that names `product`, `engineering` or `plain` lays out as it did. A
// deck never carries colours itself: it names a built-in theme or a theme id
// (`{ ref }`) its host resolves to a `DeckThemeSpec` and hands to `layoutDeck`.

import type { DeckTheme } from '../DeckSpec';
import { ACCENT_HEIGHT_IN } from '../theme';
import type { FontPair } from './scene';
import type { DeckGraphicName } from './graphics';

/** The bundled pairs. Each office family has an open family with identical advance widths. */
export const FONT_PAIRS = {
  calibri: { office: 'Calibri', embedded: 'Carlito' },
  arial: { office: 'Arial', embedded: 'Liberation Sans' },
  /** A serif for headlines: PowerPoint names Georgia; Gelasio has its advance widths. */
  georgia: { office: 'Georgia', embedded: 'Gelasio' },
} as const satisfies Record<string, FontPair>;

export type DeckTypeRole = 'display' | 'title' | 'subtitle' | 'body' | 'caption';
export type DeckFontWeight = 'regular' | 'bold';
/**
 * How a theme composes its slides from the same content. `bold`: colour fields,
 * gradient covers, filled cards and icon badges. `editorial`: a serif headline
 * face, split panels, outlined cards with a top rule. `minimal`: white space,
 * hairlines and large type, colour only as an accent.
 */
export type DeckStyle = 'bold' | 'editorial' | 'minimal' | 'playful' | 'corporate';
export const DECK_STYLES: readonly DeckStyle[] = ['bold', 'editorial', 'minimal', 'playful', 'corporate'];

/** The three compositions the layouts know; every style composes as one of them. */
export type DeckComposition = 'bold' | 'editorial' | 'minimal';

/** A decoration a style puts on its slides by default. */
export type DeckMotifDecoration = { graphic: DeckGraphicName; placement: 'corner' | 'background' | 'title' } | 'none';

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
  motif: { cover: DeckMotifDecoration; content: DeckMotifDecoration };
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
  grid?: { margin: number; gutter: number };
  /** A logo by asset id; laid out as an `image` element, no bytes fetched. */
  logo?: { assetId: string; placement: DeckLogoPlacement };
  /** Height of the accent rule under the title, in points. */
  ruleWeight: number;
  /** Corner radius of panels and cards, in points (0 = square). */
  cornerRadius: number;
  footer: { deckTitle: boolean; pageNumbers: boolean };
}

const BUILTIN_TYPE: DeckThemeSpec['typeScale'] = {
  display: { size: 48, weight: 'bold' },
  title: { size: 34, weight: 'bold' },
  subtitle: { size: 20, weight: 'regular' },
  body: { size: 17, weight: 'regular' },
  caption: { size: 13, weight: 'regular' },
  number: { size: 72, weight: 'bold' },
};

export const DEFAULT_GRID = { margin: 48, gutter: 24 } as const;
/** Hero number style when a theme does not set one. */
export const DEFAULT_NUMBER_STYLE: DeckTypeStyle = { size: 72, weight: 'bold' };

const builtin = (id: DeckTheme, name: string, colors: DeckThemeColors, font: FontPair, style: DeckStyle): DeckThemeSpec => ({
  id, name, colors, typeScale: structuredCloneType(BUILTIN_TYPE), font: { ...font }, style,
  grid: { ...DEFAULT_GRID },
  ruleWeight: Math.round(ACCENT_HEIGHT_IN * 72 * 100) / 100, cornerRadius: 10,
  footer: { deckTitle: true, pageNumbers: true },
});

function structuredCloneType(t: DeckThemeSpec['typeScale']): DeckThemeSpec['typeScale'] {
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { ...v }])) as DeckThemeSpec['typeScale'];
}

/**
 * The same theme composed in another style: the colours, logo and footer stay;
 * the style sets the headline face, the corner radius and the title weight.
 * `editorial` sets headlines in the Georgia/Gelasio pair, so the fonts handed to
 * layout and the painters must include Gelasio (`loadBundledFonts` does).
 */
export const DECK_STYLE_PRESETS: Readonly<Record<DeckStyle, DeckStylePreset>> = {
  bold: {
    label: 'Bold', composition: 'bold', cornerRadius: (t) => t.cornerRadius || 10,
    titleWeight: 'bold', displayWeight: 'bold', numberWeight: 'bold', gradients: true, fieldOrnaments: true, tint: 0.9,
    motif: { cover: 'none', content: { graphic: 'blob', placement: 'corner' } },
  },
  editorial: {
    label: 'Editorial', composition: 'editorial', headingFont: FONT_PAIRS.georgia, cornerRadius: (t) => Math.min(t.cornerRadius, 2),
    titleWeight: 'regular', displayWeight: 'regular', numberWeight: 'regular', gradients: false, fieldOrnaments: false, tint: 0.9,
    motif: { cover: { graphic: 'corner-bracket', placement: 'corner' }, content: 'none' },
  },
  minimal: {
    label: 'Minimal', composition: 'minimal', cornerRadius: () => 0,
    titleWeight: 'regular', displayWeight: 'bold', numberWeight: 'bold', gradients: false, fieldOrnaments: false, tint: 0.92,
    motif: { cover: 'none', content: 'none' },
  },
  playful: {
    label: 'Playful', composition: 'bold', font: FONT_PAIRS.calibri, cornerRadius: () => 20,
    titleWeight: 'bold', displayWeight: 'bold', numberWeight: 'bold', gradients: true, fieldOrnaments: false, tint: 0.84,
    motif: { cover: { graphic: 'confetti', placement: 'corner' }, content: { graphic: 'blob-pair', placement: 'corner' } },
  },
  corporate: {
    label: 'Corporate', composition: 'bold', font: FONT_PAIRS.arial, cornerRadius: () => 2,
    titleWeight: 'bold', displayWeight: 'bold', numberWeight: 'bold', gradients: false, fieldOrnaments: false, tint: 0.94,
    motif: { cover: { graphic: 'diagonals', placement: 'background' }, content: { graphic: 'corner-arcs', placement: 'corner' } },
  },
};

/** The composition a theme's style lays out as. */
export function styleComposition(style: DeckStyle | undefined): DeckComposition {
  return DECK_STYLE_PRESETS[style ?? 'bold'].composition;
}

/**
 * The same theme composed in another style: the colours, logo and footer stay;
 * the style's preset sets the type pairing, the weights, the corner radius,
 * and (through the layouts) the effects and the graphics motif. `editorial`
 * sets headlines in the Georgia/Gelasio pair and `corporate` in Arial/Liberation
 * Sans, so the fonts handed to layout and the painters must include them
 * (`loadBundledFonts` does).
 */
export function styledTheme(theme: DeckThemeSpec, style: DeckStyle): DeckThemeSpec {
  const p = DECK_STYLE_PRESETS[style];
  const out = structuredClone(theme);
  out.style = style;
  out.id = theme.id.endsWith(`-${style}`) ? theme.id : `${theme.id}-${style}`.slice(0, 64);
  if (p.font) out.font = { ...p.font };
  if (p.headingFont) out.headingFont = { ...p.headingFont };
  else delete out.headingFont;
  out.cornerRadius = p.cornerRadius(theme);
  out.typeScale.display = { ...out.typeScale.display, weight: p.displayWeight };
  out.typeScale.title = { ...out.typeScale.title, weight: p.titleWeight };
  out.typeScale.number = { ...(out.typeScale.number ?? DEFAULT_NUMBER_STYLE), weight: p.numberWeight };
  return out;
}

/** `product`: today's palette; the rule colour is the muted colour at 25% over the background, as before. */
export const PRODUCT_THEME: DeckThemeSpec = builtin('product', 'Product', {
  background: '#FFFFFF', surface: '#F3F1FF', text: '#15161A', muted: '#6B7280', accent: '#6D4AFF', accentInk: '#FFFFFF',
  rule: '#DADCDF', series: ['#6D4AFF', '#12B5A5', '#F5A524', '#E5484D', '#2F80ED', '#8E8E93'],
}, FONT_PAIRS.calibri, 'bold');

/** `engineering`: laid out in the Arial pair until a metric-compatible monospace is bundled. */
export const ENGINEERING_THEME: DeckThemeSpec = builtin('engineering', 'Engineering', {
  background: '#0F1117', surface: '#1A1F2B', text: '#F2F4F8', muted: '#9AA3B2', accent: '#32D3A6', accentInk: '#0F1117',
  rule: '#32363E', series: ['#32D3A6', '#4C8DFF', '#F5A524', '#E5484D', '#B07CFF', '#9AA3B2'],
}, FONT_PAIRS.arial, 'bold');

export const PLAIN_THEME: DeckThemeSpec = builtin('plain', 'Plain', {
  background: '#FFFFFF', surface: '#F1F1F1', text: '#111111', muted: '#666666', accent: '#111111', accentInk: '#FFFFFF',
  rule: '#D9D9D9', series: ['#111111', '#666666', '#999999', '#444444', '#BBBBBB', '#2B2B2B'],
}, FONT_PAIRS.arial, 'minimal');

export const BUILTIN_THEMES: Readonly<Record<DeckTheme, DeckThemeSpec>> = {
  product: PRODUCT_THEME, engineering: ENGINEERING_THEME, plain: PLAIN_THEME,
};

/** A deep copy of a built-in theme (default `product`). */
export function builtinTheme(name?: DeckTheme): DeckThemeSpec {
  return structuredClone(BUILTIN_THEMES[name ?? 'product']);
}

/**
 * The title size steps per kind of slide, derived from the type scale: the
 * cover runs from `display` down by 4 to `title`, a section from halfway
 * between them down by 2, a content slide `title`, -2, -4. The built-in scale
 * gives today's steps: 40/36/32/28, 34/32/30/28, 28/26/24.
 */
export function titleSteps(scale: Record<DeckTypeRole, DeckTypeStyle>): { title: number[]; section: number[]; content: number[] } {
  const d = scale.display.size;
  const t = scale.title.size;
  const down = (from: number, by: number): number[] => {
    const out: number[] = [];
    for (let s = from; s > t; s -= by) out.push(s);
    out.push(t);
    return out;
  };
  return { title: down(d, 4), section: down(Math.round((d + t) / 2), 2), content: [t, t - 2, t - 4] };
}

// ---------------------------------------------------------------------------
// Contrast (WCAG 2 relative luminance)
// ---------------------------------------------------------------------------

export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** WCAG relative luminance of a `#RRGGBB` colour, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two `#RRGGBB` colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [la, lb] = [relativeLuminance(a), relativeLuminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** 3:1 when every role a colour pair sets is display or title; 4.5:1 as soon as one is body-sized. */
export function requiredContrast(roles: readonly DeckTypeRole[]): number {
  return roles.every((r) => r === 'display' || r === 'title') ? 3 : 4.5;
}

type ColorRole = Exclude<keyof DeckThemeColors, 'series'>;

/**
 * Which colour sets text on which, and in what roles. The accent sets the
 * eyebrow and links at caption size as well as key figures at display size, so
 * it is held to the body ratio; `muted` on `surface` sets no text the layouts
 * draw, so it is not checked.
 */
export const CONTRAST_PAIRS: ReadonlyArray<{ fg: ColorRole; bg: ColorRole; roles: readonly DeckTypeRole[] }> = [
  { fg: 'text', bg: 'background', roles: ['display', 'title', 'body'] },
  { fg: 'muted', bg: 'background', roles: ['subtitle', 'caption'] },
  { fg: 'accent', bg: 'background', roles: ['display', 'caption'] },
  { fg: 'text', bg: 'surface', roles: ['body'] },
  { fg: 'accentInk', bg: 'accent', roles: ['caption'] },
];

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export const THEME_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
export const MIN_SERIES_COLORS = 6;
export const MAX_SERIES_COLORS = 8;
/** Sane point-size bounds per type role. */
export const TYPE_SIZE_BOUNDS: Readonly<Record<DeckTypeRole, readonly [number, number]>> = {
  display: [24, 72], title: [18, 48], subtitle: [12, 36], body: [12, 28], caption: [9, 24],
};
/** Bounds for the optional hero-number size. */
export const NUMBER_SIZE_BOUNDS = [36, 120] as const;
/** Bounds for the grid margin and gutter, in points. */
export const GRID_BOUNDS = { margin: [24, 96], gutter: [8, 48] } as const;
export const MAX_RULE_WEIGHT = 12;
export const MAX_CORNER_RADIUS = 24;

const THEME_KEYS = new Set(['id', 'name', 'colors', 'typeScale', 'font', 'headingFont', 'style', 'grid', 'logo', 'ruleWeight', 'cornerRadius', 'footer']);
const COLOR_KEYS = new Set(['background', 'surface', 'text', 'muted', 'accent', 'accentInk', 'rule', 'series']);
const COLOR_ROLES: ColorRole[] = ['background', 'surface', 'text', 'muted', 'accent', 'accentInk', 'rule'];
const TYPE_ROLES: DeckTypeRole[] = ['display', 'title', 'subtitle', 'body', 'caption'];
const PLACEMENTS = new Set<string>(['top-left', 'top-right', 'footer-left', 'footer-right']);

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const unknownKeys = (o: Record<string, unknown>, allowed: Set<string>): string[] => Object.keys(o).filter((k) => !allowed.has(k) && o[k] !== undefined);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const ratio = (v: number): string => `${Math.round(v * 100) / 100}:1`;

/**
 * Checks a theme and returns every problem it found (empty when it is usable),
 * in the deck validator's style: `theme.colors.accent: ...`.
 */
export function validateDeckTheme(input: unknown): string[] {
  const errors: string[] = [];
  if (!isObject(input)) return ['theme: expected an object'];
  for (const k of unknownKeys(input, THEME_KEYS)) errors.push(`theme: unknown field '${k}'`);

  if (typeof input.id !== 'string' || !THEME_ID_PATTERN.test(input.id)) errors.push(`theme.id: must match ${THEME_ID_PATTERN} (letters, digits, '_' and '-')`);
  if (typeof input.name !== 'string' || !input.name.trim()) errors.push('theme.name: required');
  else if (input.name.length > 60) errors.push('theme.name: longer than 60 characters');

  const colors = input.colors;
  let hexOk = false;
  if (!isObject(colors)) errors.push('theme.colors: expected an object');
  else {
    for (const k of unknownKeys(colors, COLOR_KEYS)) errors.push(`theme.colors: unknown field '${k}'`);
    hexOk = true;
    for (const role of COLOR_ROLES) {
      if (typeof colors[role] !== 'string' || !HEX_COLOR.test(colors[role] as string)) {
        errors.push(`theme.colors.${role}: must be a #RRGGBB hex colour`);
        hexOk = false;
      }
    }
    const series = colors.series;
    if (!Array.isArray(series)) errors.push(`theme.colors.series: expected ${MIN_SERIES_COLORS} to ${MAX_SERIES_COLORS} hex colours`);
    else {
      if (series.length < MIN_SERIES_COLORS || series.length > MAX_SERIES_COLORS) {
        errors.push(`theme.colors.series: ${series.length} colours, expected ${MIN_SERIES_COLORS} to ${MAX_SERIES_COLORS}`);
      }
      series.forEach((c, i) => {
        if (typeof c !== 'string' || !HEX_COLOR.test(c)) errors.push(`theme.colors.series[${i}]: must be a #RRGGBB hex colour`);
      });
    }
    if (hexOk) {
      const c = colors as unknown as DeckThemeColors;
      for (const pair of CONTRAST_PAIRS) {
        const need = requiredContrast(pair.roles);
        const got = contrastRatio(c[pair.fg], c[pair.bg]);
        if (got < need) errors.push(`theme.colors.${pair.fg}: contrast ${ratio(got)} on ${pair.bg} is below ${ratio(need)} (${pair.roles.join(', ')} text)`);
      }
    }
  }

  const scale = input.typeScale;
  if (!isObject(scale)) errors.push('theme.typeScale: expected an object');
  else {
    for (const k of unknownKeys(scale, new Set([...TYPE_ROLES, 'number']))) errors.push(`theme.typeScale: unknown field '${k}'`);
    if (scale.number !== undefined) {
      const s = scale.number;
      const [lo, hi] = NUMBER_SIZE_BOUNDS;
      if (!isObject(s) || !isNum(s.size) || s.size < lo || s.size > hi || (s.weight !== 'regular' && s.weight !== 'bold') || unknownKeys(s, new Set(['size', 'weight'])).length) {
        errors.push(`theme.typeScale.number: expected { size: ${lo} to ${hi} pt, weight: 'regular' | 'bold' }`);
      }
    }
    let sizesOk = true;
    for (const role of TYPE_ROLES) {
      const s = scale[role];
      const [lo, hi] = TYPE_SIZE_BOUNDS[role];
      if (!isObject(s)) { errors.push(`theme.typeScale.${role}: expected { size, weight }`); sizesOk = false; continue; }
      for (const k of unknownKeys(s, new Set(['size', 'weight']))) errors.push(`theme.typeScale.${role}: unknown field '${k}'`);
      if (!isNum(s.size) || s.size < lo || s.size > hi) { errors.push(`theme.typeScale.${role}.size: must be ${lo} to ${hi} pt`); sizesOk = false; }
      if (s.weight !== 'regular' && s.weight !== 'bold') errors.push(`theme.typeScale.${role}.weight: must be 'regular' or 'bold'`);
    }
    if (sizesOk) {
      const sz = (r: DeckTypeRole): number => (scale[r] as { size: number }).size;
      if (sz('display') < sz('title')) errors.push('theme.typeScale.display: must be at least the title size');
      if (sz('title') < sz('body')) errors.push('theme.typeScale.title: must be at least the body size');
    }
  }

  const font = input.font;
  const pairs = Object.values(FONT_PAIRS) as FontPair[];
  if (!isObject(font) || !pairs.some((p) => p.office === font.office && p.embedded === font.embedded) || unknownKeys(font, new Set(['office', 'embedded'])).length) {
    errors.push(`theme.font: must be one of the bundled pairs (${pairs.map((p) => `${p.office}/${p.embedded}`).join(', ')})`);
  }

  if (input.headingFont !== undefined) {
    const hf = input.headingFont;
    if (!isObject(hf) || !pairs.some((p) => p.office === hf.office && p.embedded === hf.embedded) || unknownKeys(hf, new Set(['office', 'embedded'])).length) {
      errors.push(`theme.headingFont: must be one of the bundled pairs (${pairs.map((p) => `${p.office}/${p.embedded}`).join(', ')})`);
    }
  }
  if (input.style !== undefined && !DECK_STYLES.includes(input.style as DeckStyle)) errors.push(`theme.style: must be one of ${DECK_STYLES.join(', ')}`);
  if (input.grid !== undefined) {
    const g = input.grid;
    if (!isObject(g)) errors.push('theme.grid: expected { margin, gutter }');
    else {
      for (const k of unknownKeys(g, new Set(['margin', 'gutter']))) errors.push(`theme.grid: unknown field '${k}'`);
      for (const k of ['margin', 'gutter'] as const) {
        const [lo, hi] = GRID_BOUNDS[k];
        if (!isNum(g[k]) || (g[k] as number) < lo || (g[k] as number) > hi) errors.push(`theme.grid.${k}: must be ${lo} to ${hi} pt`);
      }
    }
  }

  if (input.logo !== undefined) {
    const logo = input.logo;
    if (!isObject(logo)) errors.push('theme.logo: expected { assetId, placement }');
    else {
      for (const k of unknownKeys(logo, new Set(['assetId', 'placement']))) errors.push(`theme.logo: unknown field '${k}'`);
      if (typeof logo.assetId !== 'string' || !logo.assetId.trim() || logo.assetId.length > 200) errors.push('theme.logo.assetId: must be a non-empty string of at most 200 characters');
      if (typeof logo.placement !== 'string' || !PLACEMENTS.has(logo.placement)) errors.push(`theme.logo.placement: must be one of ${[...PLACEMENTS].join(', ')}`);
    }
  }

  if (!isNum(input.ruleWeight) || input.ruleWeight < 0 || input.ruleWeight > MAX_RULE_WEIGHT) errors.push(`theme.ruleWeight: must be 0 to ${MAX_RULE_WEIGHT} pt`);
  if (!isNum(input.cornerRadius) || input.cornerRadius < 0 || input.cornerRadius > MAX_CORNER_RADIUS) errors.push(`theme.cornerRadius: must be 0 to ${MAX_CORNER_RADIUS} pt`);

  const footer = input.footer;
  if (!isObject(footer) || typeof footer.deckTitle !== 'boolean' || typeof footer.pageNumbers !== 'boolean') {
    errors.push('theme.footer: expected { deckTitle: boolean, pageNumbers: boolean }');
  } else {
    for (const k of unknownKeys(footer, new Set(['deckTitle', 'pageNumbers']))) errors.push(`theme.footer: unknown field '${k}'`);
  }
  return errors;
}

/** Validate or throw, listing every problem. */
export function assertDeckTheme(input: unknown): DeckThemeSpec {
  const errors = validateDeckTheme(input);
  if (errors.length) throw new Error(`invalid DeckThemeSpec: ${errors.join('; ')}`);
  return input as DeckThemeSpec;
}

// ---------------------------------------------------------------------------
// A theme from design tokens
// ---------------------------------------------------------------------------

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
export const CONTRAST_STEP = 0.05;

function mix(a: string, b: string, t: number): string {
  const parse = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [ca, cb] = [parse(a), parse(b)];
  return `#${ca!.map((v, i) => Math.round(v + (cb![i]! - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** `#rgb` or `#rrggbb` (any case) as `#RRGGBB`; anything else (rgba(), var(--x)) is undefined. */
export function normalizeHex(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(v)) return v.toUpperCase();
  if (/^#[0-9A-Fa-f]{3}$/.test(v)) return `#${[...v.slice(1)].map((c) => c + c).join('')}`.toUpperCase();
  return undefined;
}

/**
 * Moves `color` toward black (on a light `against`) or white (on a dark one)
 * in fixed steps until it reaches `need`; returns the colour and the steps taken.
 */
export function adjustForContrast(color: string, against: string, need: number): { color: string; steps: number } {
  const target = relativeLuminance(against) > 0.18 ? '#000000' : '#FFFFFF';
  for (let k = 0; k <= 1 / CONTRAST_STEP; k += 1) {
    const c = k === 0 ? color : mix(color, target, Math.min(1, k * CONTRAST_STEP));
    if (contrastRatio(c, against) >= need) return { color: c, steps: k };
  }
  return { color: target, steps: Math.round(1 / CONTRAST_STEP) };
}

/**
 * A deck theme from design tokens and an optional brand. Pure. Colours a token
 * set lacks come from the `product` theme; a colour that fails its contrast
 * rule is moved toward black or white in `CONTRAST_STEP` steps until it
 * passes. Both are listed in `adjustments`. The result passes `validateDeckTheme`.
 */
export function deckThemeFromTokens(tokens: DeckTokenInput, brand?: DeckBrand): DeckThemeFromTokens {
  const adjustments: string[] = [];
  const flat: Record<string, unknown> = isObject(tokens.colors) ? { ...tokens, ...tokens.colors } : { ...tokens };
  const fallback = PRODUCT_THEME.colors;
  const pick = (role: string, keys: string[], fb: string): string => {
    for (const k of keys) {
      const hex = normalizeHex(flat[k]);
      if (hex) return hex;
    }
    adjustments.push(`${role}: no hex value in ${keys.join(' or ')}; used ${fb}`);
    return fb;
  };

  const background = pick('background', ['background'], fallback.background);
  let accent = brand ? normalizeHex(brand.accent) : undefined;
  if (brand && !accent) adjustments.push(`accent: the brand accent '${String(brand.accent)}' is not a hex colour; used the tokens' primary`);
  accent ??= pick('accent', ['primary'], fallback.accent);
  const text = pick('text', ['textPrimary'], fallback.text);
  const muted = pick('muted', ['textSecondary', 'textMuted'], fallback.muted);
  // A surface that barely differs from the background draws no visible panel;
  // tint the background toward the accent instead, as `product` does.
  let surface = normalizeHex(flat.surface);
  if (!surface || contrastRatio(surface, background) < 1.08) {
    const tinted = mix(background, accent, 0.08);
    adjustments.push(`surface: ${surface ?? 'missing'} is too close to the background to show a panel; used ${tinted}`);
    surface = tinted;
  }
  const rule = normalizeHex(flat.border) ?? mix(background, muted, 0.25);
  let accentInk = brand?.accentInk !== undefined ? normalizeHex(brand.accentInk) : undefined;
  if (brand?.accentInk !== undefined && !accentInk) adjustments.push(`accentInk: the brand accentInk '${String(brand.accentInk)}' is not a hex colour; used the tokens' inverse text`);
  accentInk ??= normalizeHex(flat.textInverse) ?? '#FFFFFF';

  const colors: DeckThemeColors = { background, surface, text, muted, accent, accentInk, rule, series: [] };
  // Fix contrast in a fixed order: text and muted against the background,
  // text against the surface, the accent against the background, then the ink.
  const fix = (fg: ColorRole, bg: ColorRole): void => {
    const need = Math.max(...CONTRAST_PAIRS.filter((p) => p.fg === fg && p.bg === bg).map((p) => requiredContrast(p.roles)));
    const before = colors[fg];
    const got = contrastRatio(before, colors[bg]);
    if (got >= need) return;
    if (fg === 'accentInk') {
      // Ink is either light or dark: take whichever of white and black reads best before stepping.
      const best = contrastRatio('#FFFFFF', colors.accent) >= contrastRatio('#000000', colors.accent) ? '#FFFFFF' : '#000000';
      colors.accentInk = best;
      adjustments.push(`accentInk: ${before} is ${ratio(got)} on the accent ${colors.accent}, below ${ratio(need)}; used ${best} (${ratio(contrastRatio(best, colors.accent))})`);
      return;
    }
    const { color, steps } = adjustForContrast(before, colors[bg], need);
    colors[fg] = color;
    const way = relativeLuminance(colors[bg]) > 0.18 ? 'darkened' : 'lightened';
    adjustments.push(`${fg}: ${before} is ${ratio(got)} on ${bg} ${colors[bg]}, below ${ratio(need)}; ${way} in ${steps} step${steps === 1 ? '' : 's'} of ${CONTRAST_STEP * 100}% to ${color} (${ratio(contrastRatio(color, colors[bg]))})`);
  };
  fix('text', 'background');
  fix('muted', 'background');
  fix('text', 'surface');
  fix('accent', 'background');
  fix('accentInk', 'accent');

  const seriesKeys = ['success', 'warning', 'danger', 'info', 'primaryDark'];
  const series = [colors.accent];
  for (const k of seriesKeys) {
    const hex = normalizeHex(flat[k]);
    if (hex && !series.includes(hex)) series.push(hex);
  }
  for (const c of fallback.series) if (series.length < MIN_SERIES_COLORS && !series.includes(c)) series.push(c);
  if (series.length < MIN_SERIES_COLORS) series.push(colors.muted);
  colors.series = series.slice(0, MAX_SERIES_COLORS);

  const radiusRaw = isObject(tokens.borderRadius) ? tokens.borderRadius.md : flat.radiusMd;
  const radiusPx = typeof radiusRaw === 'number' ? radiusRaw : typeof radiusRaw === 'string' ? parseFloat(radiusRaw) : NaN;
  // CSS px are 0.75 pt.
  const cornerRadius = Number.isFinite(radiusPx) ? Math.min(MAX_CORNER_RADIUS, Math.max(0, Math.round(radiusPx * 0.75 * 100) / 100)) : 0;

  const theme: DeckThemeSpec = {
    ...builtinTheme('product'),
    id: 'tokens',
    name: 'From design tokens',
    colors,
    font: { ...FONT_PAIRS.arial },
    cornerRadius: cornerRadius || builtinTheme('product').cornerRadius,
    ...(brand?.logoAssetId ? { logo: { assetId: brand.logoAssetId, placement: 'top-right' as const } } : {}),
  };
  return { theme: brand?.style ? styledTheme(theme, brand.style) : theme, adjustments };
}
