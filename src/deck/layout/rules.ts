// Geometry, fitting rules and layout themes, in points. The geometry is
// theme.ts's (inches) times 72, so a box sits where the existing painters put it.

import type { DeckTheme, DeckThemeRef } from '../DeckSpec';
import {
  ACCENT_HEIGHT_IN, ACCENT_WIDTH_IN, ACCENT_Y_IN, BODY_HEIGHT_IN, BODY_Y_IN,
  EYEBROW_Y_IN, FOOTER_HEIGHT_IN, FOOTER_Y_IN, MARGIN_IN, TITLE_HEIGHT_IN, TITLE_Y_IN,
} from '../theme';
import { BUILTIN_THEMES, FONT_PAIRS, builtinTheme, type DeckThemeSpec } from './themes';
import { STAGE_WIDTH, type FontPair, type Frame } from './scene';

const PT = 72;

export const MARGIN = MARGIN_IN * PT;
export const CONTENT_WIDTH = STAGE_WIDTH - 2 * MARGIN;

/** The master's furniture and the body region, in points. */
export const GEOMETRY = {
  eyebrow: { x: MARGIN, y: EYEBROW_Y_IN * PT, w: CONTENT_WIDTH, h: 0.28 * PT },
  title: { x: MARGIN, y: TITLE_Y_IN * PT, w: CONTENT_WIDTH, h: TITLE_HEIGHT_IN * PT },
  accent: { x: MARGIN, y: ACCENT_Y_IN * PT, w: ACCENT_WIDTH_IN * PT, h: ACCENT_HEIGHT_IN * PT },
  body: { x: MARGIN, y: BODY_Y_IN * PT, w: CONTENT_WIDTH, h: BODY_HEIGHT_IN * PT },
  footer: { x: MARGIN, y: FOOTER_Y_IN * PT, w: CONTENT_WIDTH, h: FOOTER_HEIGHT_IN * PT },
} satisfies Record<string, Frame>;

/** Fitting rules. Titles may shrink through their steps; body text never shrinks. */
export const RULES = {
  titleSteps: { title: [40, 36, 32, 28], section: [34, 32, 30, 28], content: [28, 26, 24] },
  titlePitch: 1.1,
  titleMaxLines: 2,
  bulletSize: 18,
  bulletPitch: 1.4,
  bulletGap: 10,
  bulletIndent: 20,
  bulletChar: '•',
  eyebrowSize: 11,
  eyebrowLetterSpacing: 1.6,
  subtitleSize: 18,
  quoteSize: 24,
  quotePitch: 1.3,
  attributionSize: 14,
  imageAltSize: 16,
  footerSize: 10,
  chartFontSize: 11,
  chartLineWidth: 3,
  tableFontSize: 14,
  tablePitch: 1.2,
  tablePadding: 6,
  /** The chart caption band below a chart that has bullets. */
  chartCaptionHeight: 1.1 * PT,
  columnGap: 0.6 * PT,
  /** Inset of the quote and image text from their panel. */
  panelInset: 0.5 * PT,
  /** Standfirst region height on title and section slides. */
  standfirstHeight: 1.6 * PT,
} as const;

/** What layout needs from a theme: the palette and a font pair. Derived from a `DeckThemeSpec` by `layoutThemeOf`. */
export interface LayoutTheme {
  name: DeckTheme;
  background: string;
  text: string;
  muted: string;
  accent: string;
  panel: string;
  /** Chart grid lines and table rules. */
  grid: string;
  series: string[];
  font: FontPair;
}

export { FONT_PAIRS };

/** `a` blended toward `b` by `t` (0 = a, 1 = b), as #RRGGBB. */
export function mixHex(a: string, b: string, t: number): string {
  const parse = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [ca, cb] = [parse(a), parse(b)];
  return `#${ca.map((v, i) => Math.round(v + (cb[i]! - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The one place a theme's colour roles become the palette layout draws with. */
export function layoutThemeOf(spec: DeckThemeSpec, name?: DeckTheme): LayoutTheme {
  const c = spec.colors;
  return {
    name: name ?? (spec.id in BUILTIN_THEMES ? spec.id as DeckTheme : 'product'),
    background: c.background, text: c.text, muted: c.muted, accent: c.accent, panel: c.surface, grid: c.rule,
    series: [...c.series], font: { ...spec.font },
  };
}

/**
 * The theme a `LayoutTheme` stands for: the built-in it names, with its
 * colours and font pair. Lets `layoutDeck` keep taking a `LayoutTheme`.
 */
export function themeSpecOf(theme: LayoutTheme): DeckThemeSpec {
  const base = builtinTheme(theme.name);
  return {
    ...base,
    colors: { ...base.colors, background: theme.background, surface: theme.panel, text: theme.text, muted: theme.muted, accent: theme.accent, rule: theme.grid, series: [...theme.series] },
    font: { ...theme.font },
  };
}

/**
 * The layout theme for a built-in theme name (default `product`). A `{ ref }`
 * cannot be resolved here (the host resolves it and passes the theme object to
 * `layoutDeck`), so it gets `product`, as the old renderers do.
 */
export function layoutTheme(name?: DeckTheme | DeckThemeRef): LayoutTheme {
  const theme = typeof name === 'string' ? name : 'product';
  return layoutThemeOf(BUILTIN_THEMES[theme], theme);
}
