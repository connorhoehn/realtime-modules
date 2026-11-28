"use strict";
// `./deck/paint-png` (Node only): a scene rasterised with resvg from its SVG.
//
// resvg is given the font files explicitly, with system fonts off, so nothing
// substitutes. resvg 2.6.2 does not fall back when an SVG names a family it was
// not given: the process is killed. So every family and style the scene uses is
// checked against the files first, and a scene naming anything else is refused
// with a thrown error before resvg is called. Rasterising out of process is
// still the safer deployment.
Object.defineProperty(exports, "__esModule", { value: true });
exports.PNG_CONTENT_TYPE = void 0;
exports.paintPng = paintPng;
const fonts_1 = require("./fonts");
const layoutDeck_1 = require("./layout/layoutDeck");
const scene_1 = require("./layout/scene");
const paint_svg_1 = require("./paint-svg");
exports.PNG_CONTENT_TYPE = 'image/png';
let resvg;
function loadResvg() {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    resvg ??= require('@resvg/resvg-js');
    return resvg;
}
/** Rasterises one scene to PNG bytes. Throws, without calling resvg, on a face it has no file for. */
function paintPng(scene, options) {
    const width = options.width ?? 1920;
    if (!Number.isInteger(width) || width < 1 || width > 8192)
        throw new RangeError(`paintPng: width ${width} is outside 1..8192`);
    const faces = (0, layoutDeck_1.sceneFaces)(scene);
    (0, fonts_1.assertFacesAvailable)(faces, options.fonts, 'paintPng');
    const fontFiles = faces.map((f) => {
        const [family, style] = f.split('|');
        return options.fonts[family][style];
    });
    const families = [...new Set(faces.map((f) => f.split('|')[0]))];
    const svg = (0, paint_svg_1.paintSceneSvg)(scene, options.stage ?? { width: scene_1.STAGE_WIDTH, height: scene_1.STAGE_HEIGHT }, options.images ? { images: options.images } : {});
    const { Resvg } = loadResvg();
    const r = new Resvg(svg, {
        fitTo: { mode: 'width', value: width },
        font: {
            loadSystemFonts: false,
            fontFiles,
            ...(families[0] ? { defaultFontFamily: families[0], sansSerifFamily: families[0] } : {}),
        },
    });
    return r.render().asPng();
}
//# sourceMappingURL=paint-png.js.map