"use strict";
// Icon glyphs as scene paths: the bundled Lucide set (24 x 24, stroke 2) scaled
// to a box and stroked in one colour. Parsed once per glyph and cached.
Object.defineProperty(exports, "__esModule", { value: true });
exports.isIconName = void 0;
exports.iconElement = iconElement;
const icon_data_1 = require("./icon-data");
const path_1 = require("./path");
const cache = new Map();
const isIconName = (name) => typeof name === 'string' && Object.prototype.hasOwnProperty.call(icon_data_1.ICON_PATHS, name);
exports.isIconName = isIconName;
function glyph(name) {
    let cmds = cache.get(name);
    if (!cmds) {
        cmds = icon_data_1.ICON_PATHS[name].flatMap((d) => (0, path_1.parsePath)(d));
        cache.set(name, cmds);
    }
    return cmds;
}
/** An icon drawn in a `size` point square at (x, y); the stroke scales with it (2/24 of the size, at least 1 pt). */
function iconElement(name, x, y, size, color) {
    const s = size / 24;
    return {
        kind: 'path', x, y, w: size, h: size, icon: name,
        commands: (0, path_1.transformPath)(glyph(name), s, x, y),
        fill: null, stroke: { color, width: Math.max(1, Math.round(2 * s * 100) / 100) },
    };
}
//# sourceMappingURL=icons.js.map