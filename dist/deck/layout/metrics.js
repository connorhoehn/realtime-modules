"use strict";
// Font metrics as the caller supplies them. Layout never opens a font file, so
// it runs anywhere: Node passes metrics read with fontkit (`./deck/fonts`), a
// browser can pass a table it fetched as JSON (`metricsFromTable`).
Object.defineProperty(exports, "__esModule", { value: true });
exports.Measurer = void 0;
exports.faceFromTable = faceFromTable;
exports.metricsFromTables = metricsFromTables;
/** Builds a face from a table. Pure: the same table measures the same everywhere. */
function faceFromTable(table) {
    return {
        unitsPerEm: table.unitsPerEm,
        ascent: table.ascent,
        descent: table.descent,
        advance(text) {
            const chars = Array.from(text);
            let total = 0;
            for (let i = 0; i < chars.length; i += 1) {
                total += table.advances[chars[i]] ?? table.fallbackAdvance;
                if (table.kerning && i > 0)
                    total += table.kerning[chars[i - 1] + chars[i]] ?? 0;
            }
            return total;
        },
    };
}
/** Metrics from tables keyed by family, then style. */
function metricsFromTables(tables) {
    const faces = new Map();
    for (const [family, styles] of Object.entries(tables)) {
        for (const [style, table] of Object.entries(styles)) {
            if (table)
                faces.set(`${family}|${style}`, faceFromTable(table));
        }
    }
    return { face: (family, style) => faces.get(`${family}|${style}`) };
}
/**
 * A measuring view over FontMetrics in points, with a per-call cache so a
 * layout run measures each candidate string once. Throws on a missing face:
 * layout must never guess a width.
 */
class Measurer {
    metrics;
    cache = new Map();
    constructor(metrics) {
        this.metrics = metrics;
    }
    face(family, style) {
        const face = this.metrics.face(family, style);
        if (!face)
            throw new Error(`layoutDeck: no font metrics for ${family} ${style}`);
        return face;
    }
    /** Advance width in points of `text` at `size`, plus `letterSpacing` between characters. */
    width(family, style, text, size, letterSpacing = 0) {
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
    vertical(family, style, size) {
        const face = this.face(family, style);
        return { ascent: (face.ascent / face.unitsPerEm) * size, descent: (face.descent / face.unitsPerEm) * size };
    }
}
exports.Measurer = Measurer;
//# sourceMappingURL=metrics.js.map