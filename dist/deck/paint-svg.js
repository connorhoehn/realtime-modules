"use strict";
// `./deck/paint-svg`: a scene as SVG, points as user units (960 x 540).
//
// Inert, like the existing preview: no <script>, <foreignObject>, <use>, event
// handlers, and no href or src of any kind (a paragraph's link is drawn as
// plain text). Text escapes '=' along with the XML characters (escapeXml), so
// quoted markup in a bullet cannot trip an inertness check. The SVG names only
// each text's embedded family; rasterise it with those fonts (paint-png).
//
// The one exception is opt-in: given `images`, an image element whose bytes are
// in the set is drawn as a `data:` image (never a network URL), clipped to its
// frame. Without the option the output stays free of any href.
Object.defineProperty(exports, "__esModule", { value: true });
exports.SVG_SCENE_CONTENT_TYPE = void 0;
exports.paintSceneSvg = paintSceneSvg;
exports.paintSvg = paintSvg;
const renderSlideSvg_1 = require("./renderSlideSvg");
const path_1 = require("./layout/path");
const paint_images_1 = require("./paint-images");
const scene_1 = require("./layout/scene");
exports.SVG_SCENE_CONTENT_TYPE = 'image/svg+xml';
const n = (v) => String(Math.round(v * 100) / 100 || 0);
const attr = (v) => (0, renderSlideSvg_1.escapeXml)(v);
const WEIGHT = { regular: 400, bold: 700, italic: 400 };
function text(t, doc) {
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
            const baseline = t.y + l.baseline;
            const y = n(baseline);
            if (i === 0 && p.bullet)
                out.push(`<text x="${n(t.x)}" y="${y}" ${font}>${(0, renderSlideSvg_1.escapeXml)(p.bullet.char)}</text>`);
            if (!l.segments) {
                out.push(`<text x="${n(t.x + l.dx)}" y="${y}" ${font} xml:space="preserve">${(0, renderSlideSvg_1.escapeXml)(l.text)}</text>`);
                return;
            }
            const spans = [];
            for (const s of l.segments) {
                const x = t.x + l.dx + s.dx;
                if (s.highlight)
                    out.push(`<rect x="${n(x - 2)}" y="${n(baseline - t.size * 0.86)}" width="${n(s.width + 4)}" height="${n(t.size * 1.12)}" rx="${n(t.size * 0.12)}" fill="${attr(s.highlight)}"/>`);
                const color = s.color ?? t.color;
                let paint = attr(color);
                if (s.to) {
                    const id = `g${doc.next++}`;
                    doc.defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(x)}" y1="0" x2="${n(x + s.width)}" y2="0"><stop offset="0" stop-color="${attr(color)}"/><stop offset="1" stop-color="${attr(s.to)}"/></linearGradient>`);
                    paint = `url(#${id})`;
                }
                const look = [
                    s.bold ? 'font-weight="700"' : '',
                    s.outline ? `fill="none" stroke="${paint}" stroke-width="${n(Math.max(1, t.size * 0.035))}"` : (s.color || s.to ? `fill="${paint}"` : ''),
                ].filter(Boolean).join(' ');
                spans.push(`<tspan x="${n(x)}"${look ? ` ${look}` : ''}>${(0, renderSlideSvg_1.escapeXml)(s.text)}</tspan>`);
                if (s.underline)
                    out.push(`<line x1="${n(x)}" y1="${n(baseline + t.size * 0.12)}" x2="${n(x + s.width)}" y2="${n(baseline + t.size * 0.12)}" stroke="${attr(color)}" stroke-width="${n(Math.max(1, t.size * 0.06))}"/>`);
            }
            out.push(`<text y="${y}" ${font} xml:space="preserve">${spans.join('')}</text>`);
        });
    }
    if (!t.shadow)
        return out.join('');
    const id = `s${doc.next++}`;
    const sh = t.shadow;
    doc.defs.push(`<filter id="${id}" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="${n(sh.dx)}" dy="${n(sh.dy)}" stdDeviation="${n(sh.blur / 2)}" flood-color="${attr(sh.color)}" flood-opacity="${n(sh.opacity)}"/></filter>`);
    return `<g filter="url(#${id})">${out.join('')}</g>`;
}
function gradientFill(doc, from, g) {
    const id = `g${doc.next++}`;
    const [x2, y2] = g.angle === 0 ? [1, 0] : g.angle === 90 ? [0, 1] : [1, 1];
    doc.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${attr(from)}"/><stop offset="1" stop-color="${attr(g.to)}"/></linearGradient>`);
    return `url(#${id})`;
}
function image(doc, e) {
    const img = (0, paint_images_1.imageFor)(e, doc.images);
    const size = img && (0, paint_images_1.imageSize)(img);
    if (!img || !size)
        return '';
    const id = `c${doc.next++}`;
    const r = (0, paint_images_1.fitRect)(e, size);
    doc.defs.push(`<clipPath id="${id}"><rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}"${e.radius ? ` rx="${n(e.radius)}"` : ''}/></clipPath>`);
    return `<image x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" clip-path="url(#${id})" preserveAspectRatio="none" href="data:${img.type};base64,${(0, paint_images_1.base64)(img.data)}"/>`;
}
function element(e, doc) {
    switch (e.kind) {
        case 'text': return text(e, doc);
        case 'rect': {
            const paint = e.fill && e.gradient ? gradientFill(doc, e.fill, e.gradient) : e.fill;
            const fill = (paint ? `fill="${attr(paint)}"` : 'fill="none"') + (e.opacity !== undefined && e.opacity < 1 ? ` fill-opacity="${n(e.opacity)}"` : '');
            const stroke = e.stroke
                ? ` stroke="${attr(e.stroke.color)}" stroke-width="${n(e.stroke.width)}"${e.stroke.dash ? ' stroke-dasharray="4 3"' : ''}`
                : '';
            const rx = e.radius ? ` rx="${n(e.radius)}"` : '';
            return `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}"${rx} ${fill}${stroke}/>`;
        }
        case 'line':
            return `<line x1="${n(e.x1)}" y1="${n(e.y1)}" x2="${n(e.x2)}" y2="${n(e.y2)}" stroke="${attr(e.color)}" stroke-width="${n(e.width)}"${e.dash ? ' stroke-dasharray="4 3"' : ''}/>`;
        case 'ellipse': {
            const fill = (e.fill ? `fill="${attr(e.fill)}"` : 'fill="none"') + (e.opacity !== undefined && e.opacity < 1 ? ` fill-opacity="${n(e.opacity)}"` : '');
            const stroke = e.stroke ? ` stroke="${attr(e.stroke.color)}" stroke-width="${n(e.stroke.width)}"` : '';
            return `<ellipse cx="${n(e.x + e.w / 2)}" cy="${n(e.y + e.h / 2)}" rx="${n(e.w / 2)}" ry="${n(e.h / 2)}" ${fill}${stroke}/>`;
        }
        case 'path': {
            const fill = e.fill ? `fill="${attr(e.fill)}"` : 'fill="none"';
            const stroke = e.stroke ? ` stroke="${attr(e.stroke.color)}" stroke-width="${n(e.stroke.width)}" stroke-linecap="round" stroke-linejoin="round"` : '';
            const op = e.opacity !== undefined && e.opacity < 1 ? ` opacity="${n(e.opacity)}"` : '';
            return `<path d="${(0, path_1.pathData)(e.commands)}" ${fill}${stroke}${op}/>`;
        }
        case 'polyline':
            return `<polyline points="${e.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="none" stroke="${attr(e.color)}" stroke-width="${n(e.width)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        case 'polygon':
            return `<polygon points="${e.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${attr(e.fill)}"/>`;
        case 'circle':
            return `<circle cx="${n(e.cx)}" cy="${n(e.cy)}" r="${n(e.r)}" fill="${attr(e.fill)}"/>`;
        case 'chart':
        case 'table':
            return e.parts.map((p) => element(p, doc)).join('');
        case 'image':
            return image(doc, e);
    }
}
/** One scene as a standalone SVG document. */
function paintSceneSvg(scene, stage = { width: scene_1.STAGE_WIDTH, height: scene_1.STAGE_HEIGHT }, options = {}) {
    const w = n(stage.width);
    const h = n(stage.height);
    const doc = { defs: [], next: 0, ...(options.images ? { images: options.images } : {}) };
    const body = scene.elements.map((e) => element(e, doc));
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${attr(scene.title)}">`,
        `<title>${(0, renderSlideSvg_1.escapeXml)(scene.title)}</title>`,
        ...(doc.defs.length ? [`<defs>${doc.defs.join('')}</defs>`] : []),
        `<rect width="${w}" height="${h}" fill="${attr(scene.background)}"/>`,
        ...body,
        '</svg>',
    ].join('');
}
/** Every scene of a laid-out deck, in order. */
function paintSvg(layout, options = {}) {
    return layout.scenes.map((scene) => paintSceneSvg(scene, layout.stage, options));
}
//# sourceMappingURL=paint-svg.js.map