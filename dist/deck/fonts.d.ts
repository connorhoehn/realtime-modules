import type { FontMetrics } from './layout/metrics';
import type { FontStyle } from './layout/scene';
/** Family -> style -> font file path. */
export type FontFileSet = Record<string, Partial<Record<FontStyle, string>>>;
/** The folder holding the bundled TTF files (`assets/fonts` in the package). */
export declare const BUNDLED_FONT_DIR: string;
/** The bundled families (Carlito, Liberation Sans, Gelasio) in regular, bold and italic. */
export declare function bundledFontFiles(dir?: string): FontFileSet;
/**
 * Metrics for every face in `files`, shaped with fontkit's default features
 * (kerning on), which is how pdfkit and resvg shape the same text.
 */
export declare function loadFontMetrics(files: FontFileSet): FontMetrics;
/** The bundled files and their metrics, ready for layoutDeck and the painters. */
export declare function loadBundledFonts(dir?: string): {
    files: FontFileSet;
    metrics: FontMetrics;
};
/** Throws unless every `family|style` in `faces` has a file in `files`. */
export declare function assertFacesAvailable(faces: string[], files: FontFileSet, who: string): void;
//# sourceMappingURL=fonts.d.ts.map