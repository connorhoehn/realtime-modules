// `./deck/fonts` (Node only): the bundled font files and their metrics, read
// with fontkit. Layout takes the metrics; the PDF and PNG painters take the files.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { FaceMetrics, FontMetrics } from './layout/metrics';
import type { FontStyle } from './layout/scene';

/** Family -> style -> font file path. */
export type FontFileSet = Record<string, Partial<Record<FontStyle, string>>>;

interface FontkitFont {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  layout(text: string): { advanceWidth: number };
}
interface Fontkit { openSync(path: string): FontkitFont }

// fontkit is an optional dependency; it is loaded on first use so that
// importing this module costs nothing until metrics are asked for.
let fontkit: Fontkit | undefined;
function loadFontkit(): Fontkit {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  fontkit ??= require('fontkit') as Fontkit;
  return fontkit;
}

/** The folder holding the bundled TTF files (`assets/fonts` in the package). */
export const BUNDLED_FONT_DIR = join(__dirname, '..', '..', 'assets', 'fonts');

const FILES: Record<string, Record<FontStyle, string>> = {
  Carlito: { regular: 'Carlito-Regular.ttf', bold: 'Carlito-Bold.ttf', italic: 'Carlito-Italic.ttf' },
  'Liberation Sans': { regular: 'LiberationSans-Regular.ttf', bold: 'LiberationSans-Bold.ttf', italic: 'LiberationSans-Italic.ttf' },
  Gelasio: { regular: 'Gelasio-Regular.ttf', bold: 'Gelasio-Bold.ttf', italic: 'Gelasio-Italic.ttf' },
};

/** The bundled families (Carlito, Liberation Sans, Gelasio) in regular, bold and italic. */
export function bundledFontFiles(dir: string = BUNDLED_FONT_DIR): FontFileSet {
  const out: FontFileSet = {};
  for (const [family, styles] of Object.entries(FILES)) {
    out[family] = {};
    for (const [style, file] of Object.entries(styles)) {
      const path = join(dir, file);
      if (!existsSync(path)) throw new Error(`bundledFontFiles: missing ${path}`);
      out[family]![style as FontStyle] = path;
    }
  }
  return out;
}

/**
 * Metrics for every face in `files`, shaped with fontkit's default features
 * (kerning on), which is how pdfkit and resvg shape the same text.
 */
export function loadFontMetrics(files: FontFileSet): FontMetrics {
  const faces = new Map<string, FaceMetrics>();
  for (const [family, styles] of Object.entries(files)) {
    for (const [style, path] of Object.entries(styles)) {
      if (!path) continue;
      const font = loadFontkit().openSync(path);
      faces.set(`${family}|${style}`, {
        unitsPerEm: font.unitsPerEm,
        ascent: font.ascent,
        descent: -font.descent,
        advance: (text: string) => font.layout(text).advanceWidth,
      });
    }
  }
  return { face: (family, style) => faces.get(`${family}|${style}`) };
}

/** The bundled files and their metrics, ready for layoutDeck and the painters. */
export function loadBundledFonts(dir?: string): { files: FontFileSet; metrics: FontMetrics } {
  const files = bundledFontFiles(dir);
  return { files, metrics: loadFontMetrics(files) };
}

/** Throws unless every `family|style` in `faces` has a file in `files`. */
export function assertFacesAvailable(faces: string[], files: FontFileSet, who: string): void {
  const missing = faces.filter((f) => {
    const [family, style] = f.split('|') as [string, FontStyle];
    return !files[family]?.[style];
  });
  if (missing.length) {
    throw new Error(`${who}: no font file for ${missing.map((f) => f.replace('|', ' ')).join(', ')}; pass every family and style the scenes use`);
  }
}
