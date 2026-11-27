// Font metrics as the caller supplies them. Layout never opens a font file, so
// it runs anywhere: Node passes metrics read with fontkit (`./deck/fonts`), a
// browser can pass a table it fetched as JSON (`metricsFromTable`).

import type { FontStyle } from './scene';

/** One face (a family in one style). All values in font units. */
export interface FaceMetrics {
  unitsPerEm: number;
  /** Distance from baseline to the top of the line box (positive). */
  ascent: number;
  /** Distance from baseline to the bottom of the line box (positive). */
  descent: number;
  /** Advance width of `text` shaped the way the painters shape it (kerning on). */
  advance(text: string): number;
}

export interface FontMetrics {
  /** The face for an embedded family and style, or undefined when it is not available. */
  face(family: string, style: FontStyle): FaceMetrics | undefined;
}

/** A face as plain data: per-character advances and optional kerning pairs. */
export interface FaceMetricsTable {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  /** Advance per character (a single code point as the key). */
  advances: Record<string, number>;
  /** Advance for any character missing from `advances`. */
  fallbackAdvance: number;
  /** Adjustment for an adjacent pair (two code points as the key), added to the pair's advances. */
  kerning?: Record<string, number>;
}

/** Builds a face from a table. Pure: the same table measures the same everywhere. */
export function faceFromTable(table: FaceMetricsTable): FaceMetrics {
  return {
    unitsPerEm: table.unitsPerEm,
    ascent: table.ascent,
    descent: table.descent,
    advance(text: string): number {
      const chars = Array.from(text);
      let total = 0;
      for (let i = 0; i < chars.length; i += 1) {
        total += table.advances[chars[i]!] ?? table.fallbackAdvance;
        if (table.kerning && i > 0) total += table.kerning[chars[i - 1]! + chars[i]!] ?? 0;
      }
      return total;
    },
  };
}

/** Metrics from tables keyed by family, then style. */
export function metricsFromTables(tables: Record<string, Partial<Record<FontStyle, FaceMetricsTable>>>): FontMetrics {
  const faces = new Map<string, FaceMetrics>();
  for (const [family, styles] of Object.entries(tables)) {
    for (const [style, table] of Object.entries(styles)) {
      if (table) faces.set(`${family}|${style}`, faceFromTable(table));
    }
  }
  return { face: (family, style) => faces.get(`${family}|${style}`) };
}

/**
 * A measuring view over FontMetrics in points, with a per-call cache so a
 * layout run measures each candidate string once. Throws on a missing face:
 * layout must never guess a width.
 */
export class Measurer {
  private readonly cache = new Map<string, number>();
  constructor(private readonly metrics: FontMetrics) {}

  private face(family: string, style: FontStyle): FaceMetrics {
    const face = this.metrics.face(family, style);
    if (!face) throw new Error(`layoutDeck: no font metrics for ${family} ${style}`);
    return face;
  }

  /** Advance width in points of `text` at `size`, plus `letterSpacing` between characters. */
  width(family: string, style: FontStyle, text: string, size: number, letterSpacing = 0): number {
    const key = `${family}|${style}|${text}`;
    let em = this.cache.get(key);
    if (em === undefined) {
      const face = this.face(family, style);
      em = face.advance(text) / face.unitsPerEm;
      this.cache.set(key, em);
    }
    const gaps = Math.max(0, Array.from(text).length - 1);
    return em * size + letterSpacing * gaps;
  }

  /** Ascent and descent in points at `size`. */
  vertical(family: string, style: FontStyle, size: number): { ascent: number; descent: number } {
    const face = this.face(family, style);
    return { ascent: (face.ascent / face.unitsPerEm) * size, descent: (face.descent / face.unitsPerEm) * size };
  }
}
