"use strict";
// `./deck/paint-svg`: a scene as SVG, points as user units (960 x 540).
//
// Inert, like the existing preview: no <script>, <foreignObject>, <use>, event
// handlers, and no href or src of any kind (a paragraph's link is drawn as
// plain text). Text escapes '=' along with the XML characters (escapeXml), so
// quoted markup in a bullet cannot trip an inertness check. The SVG names only
// each text's embedded family; rasterise it with those fonts (paint-png).
Object.defineProperty(exports, "__esModule", { value: true });
exports.SVG_SCENE_CONTENT_TYPE = void 0;
exports.paintSceneSvg = paintSceneSvg;
exports.paintSvg = paintSvg;
const renderSlideSvg_1 = require("./renderSlideSvg");
const scene_1 = require("./layout/scene");
exports.SVG_SCENE_CONTENT_TYPE = 'image/svg+xml';
const n = (v) => String(Math.round(v * 100) / 100 || 0);
const attr = (v) => (0, renderSlideSvg_1.escapeXml)(v);
const WEIGHT = { regular: 400, bold: 700, italic: 400 };
function text(t) {
    const font = [
        `font-family="${attr(t.font.embedded)}"`,
        `font-size="${n(t.size)}"`,
        `font-weight="${WEIGHT[t.style]}"`,
        t.style === 'italic' ? 'font-style="italic"' : '',
        `fill="${attr(t.color)}"`,
        t.letterSpacing ? `letter-spacing="${n(t.letterSpacing)}"` : '',
    ].filter(Boolean).join(' ');
    const out = [];
    for (const p of t.paragraphs) {
        p.lines.forEach((l, i) => {
            const y = n(t.y + l.baseline);
            if (i === 0 && p.bullet)
                out.push(`<text x="${n(t.x)}" y="${y}" ${font}>${(0, renderSlideSvg_1.escapeXml)(p.bullet.char)}</text>`);
            out.push(`<text x="${n(t.x + l.dx)}" y="${y}" ${font} xml:space="preserve">${(0, renderSlideSvg_1.escapeXml)(l.text)}</text>`);
        });
    }
    return out.join('');
}
function element(e) {
    switch (e.kind) {
        case 'text': return text(e);
        case 'rect': {
            const fill = e.fill ? `fill="${attr(e.fill)}"` : 'fill="none"';
            const stroke = e.stroke
                ? ` stroke="${attr(e.stroke.color)}" stroke-width="${n(e.stroke.width)}"${e.stroke.dash ? ' stroke-dasharray="4 3"' : ''}`
                : '';
            const rx = e.radius ? ` rx="${n(e.radius)}"` : '';
            return `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}"${rx} ${fill}${stroke}/>`;
        }
        case 'line':
            return `<line x1="${n(e.x1)}" y1="${n(e.y1)}" x2="${n(e.x2)}" y2="${n(e.y2)}" stroke="${attr(e.color)}" stroke-width="${n(e.width)}"/>`;
        case 'polyline':
            return `<polyline points="${e.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="none" stroke="${attr(e.color)}" stroke-width="${n(e.width)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        case 'polygon':
            return `<polygon points="${e.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${attr(e.fill)}"/>`;
        case 'circle':
            return `<circle cx="${n(e.cx)}" cy="${n(e.cy)}" r="${n(e.r)}" fill="${attr(e.fill)}"/>`;
        case 'chart':
        case 'table':
            return e.parts.map(element).join('');
        case 'image':
            // No bytes ride the scene yet; the layout draws the frame and caption.
            return '';
    }
}
/** One scene as a standalone SVG document. */
function paintSceneSvg(scene, stage = { width: scene_1.STAGE_WIDTH, height: scene_1.STAGE_HEIGHT }) {
    const w = n(stage.width);
    const h = n(stage.height);
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${attr(scene.title)}">`,
        `<title>${(0, renderSlideSvg_1.escapeXml)(scene.title)}</title>`,
        `<rect width="${w}" height="${h}" fill="${attr(scene.background)}"/>`,
        ...scene.elements.map(element),
        '</svg>',
    ].join('');
}
/** Every scene of a laid-out deck, in order. */
function paintSvg(layout) {
    return layout.scenes.map((scene) => paintSceneSvg(scene, layout.stage));
}
//# sourceMappingURL=paint-svg.js.map