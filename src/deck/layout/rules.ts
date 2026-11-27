// Geometry, fitting rules and layout themes, in points. The geometry is
// theme.ts's (inches) times 72, so a box sits where the existing painters put it.

import type { DeckTheme } from '../DeckSpec';
import {
  ACCENT_HEIGHT_IN, ACCENT_WIDTH_IN, ACCENT_Y_IN, BODY_HEIGHT_IN, BODY_Y_IN,
  EYEBROW_Y_IN, FOOTER_HEIGHT_IN, FOOTER_Y_IN, MARGIN_IN, TITLE_HEIGHT_IN, TITLE_Y_IN,
  paletteFor,
} from '../theme';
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

/** What layout needs from a theme: the palette and a font pair. */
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

/** The bundled pairs. Each office family has an open family with identical advance widths. */
export const FONT_PAIRS = {
  calibri: { office: 'Calibri', embedded: 'Carlito' },
  arial: { office: 'Arial', embedded: 'Liberation Sans' },
} as const satisfies Record<string, FontPair>;

/**
 * The font pair per built-in theme. `engineering` names Consolas today, and no
 * metric-compatible monospace is bundled yet, so it is laid out and painted in
 * the Arial pair until one is (its colours are unchanged).
 */
const THEME_FONTS: Record<DeckTheme, FontPair> = {
  product: FONT_PAIRS.calibri,
  engineering: FONT_PAIRS.arial,
  plain: FONT_PAIRS.arial,
};

/** `a` blended toward `b` by `t` (0 = a, 1 = b), as #RRGGBB. */
export function mixHex(a: string, b: string, t: number): string {
  const parse = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [ca, cb] = [parse(a), parse(b)];
  return `#${ca.map((v, i) => Math.round(v + (cb[i]! - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The layout theme for a built-in theme name (default `product`). */
export function layoutTheme(name?: DeckTheme): LayoutTheme {
  const theme = name ?? 'product';
  const p = paletteFor(theme);
  return {
    name: theme,
    background: p.background,
    text: p.text,
    muted: p.muted,
    accent: p.accent,
    panel: p.panel,
    // The preview's grid is the muted colour at 25% over the background.
    grid: mixHex(p.background, p.muted, 0.25),
    series: [...p.series],
    font: THEME_FONTS[theme],
  };
}
