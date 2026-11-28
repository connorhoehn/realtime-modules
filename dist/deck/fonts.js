"use strict";
// `./deck/fonts` (Node only): the bundled font files and their metrics, read
// with fontkit. Layout takes the metrics; the PDF and PNG painters take the files.
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUNDLED_FONT_DIR = void 0;
exports.bundledFontFiles = bundledFontFiles;
exports.loadFontMetrics = loadFontMetrics;
exports.loadBundledFonts = loadBundledFonts;
exports.assertFacesAvailable = assertFacesAvailable;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
// fontkit is an optional dependency; it is loaded on first use so that
// importing this module costs nothing until metrics are asked for.
let fontkit;
function loadFontkit() {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fontkit ??= require('fontkit');
    return fontkit;
}
/** The folder holding the bundled TTF files (`assets/fonts` in the package). */
exports.BUNDLED_FONT_DIR = (0, node_path_1.join)(__dirname, '..', '..', 'assets', 'fonts');
const FILES = {
    Carlito: { regular: 'Carlito-Regular.ttf', bold: 'Carlito-Bold.ttf', italic: 'Carlito-Italic.ttf' },
    'Liberation Sans': { regular: 'LiberationSans-Regular.ttf', bold: 'LiberationSans-Bold.ttf', italic: 'LiberationSans-Italic.ttf' },
    Gelasio: { regular: 'Gelasio-Regular.ttf', bold: 'Gelasio-Bold.ttf', italic: 'Gelasio-Italic.ttf' },
};
/** The bundled families (Carlito, Liberation Sans, Gelasio) in regular, bold and italic. */
function bundledFontFiles(dir = exports.BUNDLED_FONT_DIR) {
    const out = {};
    for (const [family, styles] of Object.entries(FILES)) {
        out[family] = {};
        for (const [style, file] of Object.entries(styles)) {
            const path = (0, node_path_1.join)(dir, file);
            if (!(0, node_fs_1.existsSync)(path))
                throw new Error(`bundledFontFiles: missing ${path}`);
            out[family][style] = path;
        }
    }
    return out;
}
/**
 * Metrics for every face in `files`, shaped with fontkit's default features
 * (kerning on), which is how pdfkit and resvg shape the same text.
 */
function loadFontMetrics(files) {
    const faces = new Map();
    for (const [family, styles] of Object.entries(files)) {
        for (const [style, path] of Object.entries(styles)) {
            if (!path)
                continue;
            const font = loadFontkit().openSync(path);
            faces.set(`${family}|${style}`, {
                unitsPerEm: font.unitsPerEm,
                ascent: font.ascent,
                descent: -font.descent,
                advance: (text) => font.layout(text).advanceWidth,
            });
        }
    }
    return { face: (family, style) => faces.get(`${family}|${style}`) };
}
/** The bundled files and their metrics, ready for layoutDeck and the painters. */
function loadBundledFonts(dir) {
    const files = bundledFontFiles(dir);
    return { files, metrics: loadFontMetrics(files) };
}
/** Throws unless every `family|style` in `faces` has a file in `files`. */
function assertFacesAvailable(faces, files, who) {
    const missing = faces.filter((f) => {
        const [family, style] = f.split('|');
        return !files[family]?.[style];
    });
    if (missing.length) {
        throw new Error(`${who}: no font file for ${missing.map((f) => f.replace('|', ' ')).join(', ')}; pass every family and style the scenes use`);
    }
}
//# sourceMappingURL=fonts.js.map