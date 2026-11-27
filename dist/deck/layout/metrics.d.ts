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
export declare function faceFromTable(table: FaceMetricsTable): FaceMetrics;
/** Metrics from tables keyed by family, then style. */
export declare function metricsFromTables(tables: Record<string, Partial<Record<FontStyle, FaceMetricsTable>>>): FontMetrics;
/**
 * A measuring view over FontMetrics in points, with a per-call cache so a
 * layout run measures each candidate string once. Throws on a missing face:
 * layout must never guess a width.
 */
export declare class Measurer {
    private readonly metrics;
    private readonly cache;
    constructor(metrics: FontMetrics);
    private face;
    /** Advance width in points of `text` at `size`, plus `letterSpacing` between characters. */
    width(family: string, style: FontStyle, text: string, size: number, letterSpacing?: number): number;
    /** Ascent and descent in points at `size`. */
    vertical(family: string, style: FontStyle, size: number): {
        ascent: number;
        descent: number;
    };
}
//# sourceMappingURL=metrics.d.ts.map