"use strict";
// `./deck/paint-pdf` (Node only): the scenes as a vector PDF with pdfkit.
//
// One page per scene at the stage size in points, text drawn at the measured
// baselines in embedded subset fonts (selectable, in reading order), a
// bookmark per slide, links where a paragraph has one, charts as vector paths.
Object.defineProperty(exports, "__esModule", { value: true });
exports.PDF_CONTENT_TYPE = void 0;
exports.paintPdf = paintPdf;
const fonts_1 = require("./fonts");
const layoutDeck_1 = require("./layout/layoutDeck");
const paint_images_1 = require("./paint-images");
exports.PDF_CONTENT_TYPE = 'application/pdf';
let PDFDocument;
function loadPdfkit() {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    PDFDocument ??= require('pdfkit');
    return PDFDocument;
}
const fontName = (family, style) => `${family}-${style}`;
function drawLines(doc, t, dx, dy, shadow) {
    const base = fontName(t.font.embedded, t.style);
    for (const p of t.paragraphs) {
        p.lines.forEach((l, i) => {
            const y = t.y + l.baseline + dy;
            const opts = { lineBreak: false, baseline: 'alphabetic', characterSpacing: t.letterSpacing };
            doc.font(base).fontSize(t.size).fillColor(shadow ? t.shadow.color : t.color);
            if (i === 0 && p.bullet)
                doc.text(p.bullet.char, t.x + dx, y, opts);
            if (!l.segments) {
                doc.text(l.text, t.x + l.dx + dx, y, p.link && !shadow ? { ...opts, link: p.link } : opts);
                return;
            }
            for (const s of l.segments) {
                const x = t.x + l.dx + s.dx + dx;
                const color = shadow ? t.shadow.color : s.color ?? t.color;
                if (s.highlight && !shadow)
                    doc.rect(x - 2, y - t.size * 0.86, s.width + 4, t.size * 1.12).fill(s.highlight);
                doc.font(s.bold ? fontName(t.font.embedded, 'bold') : base).fontSize(t.size);
                let paint = color;
                if (s.to && !shadow) {
                    const g = doc.linearGradient(x, 0, x + s.width, 0);
                    g.stop(0, color);
                    g.stop(1, s.to);
                    paint = g;
                }
                if (s.outline && !shadow) {
                    doc.lineWidth(Math.max(1, t.size * 0.035)).strokeColor(color);
                    doc.text(s.text, x, y, { ...opts, stroke: true, fill: false });
                }
                else {
                    doc.fillColor(paint);
                    doc.text(s.text, x, y, opts);
                }
                if (s.underline && !shadow)
                    doc.rect(x, y + t.size * 0.09, s.width, Math.max(1, t.size * 0.06)).fill(color);
            }
        });
    }
}
function drawText(doc, t) {
    if (t.shadow) {
        // PDF has no blur: a soft offset copy at the shadow's opacity.
        doc.save();
        doc.fillOpacity(t.shadow.opacity * 0.8);
        drawLines(doc, t, t.shadow.dx, t.shadow.dy, true);
        doc.restore();
    }
    drawLines(doc, t, 0, 0, false);
}
function tracePath(doc, cmds) {
    for (const c of cmds) {
        if (c.op === 'M')
            doc.moveTo(c.x, c.y);
        else if (c.op === 'L')
            doc.lineTo(c.x, c.y);
        else if (c.op === 'C')
            doc.bezierCurveTo(c.x1, c.y1, c.x2, c.y2, c.x, c.y);
        else
            doc.closePath();
    }
    return doc;
}
function withOpacity(doc, opacity, paint) {
    if (opacity === undefined || opacity >= 1) {
        paint();
        return;
    }
    doc.save();
    doc.fillOpacity(opacity);
    paint();
    doc.restore();
}
function draw(doc, e, images) {
    switch (e.kind) {
        case 'text':
            drawText(doc, e);
            return;
        case 'rect':
            {
                const shape = () => (e.radius ? doc.roundedRect(e.x, e.y, e.w, e.h, e.radius) : doc.rect(e.x, e.y, e.w, e.h));
                if (e.fill && e.gradient) {
                    const g = e.gradient;
                    const grad = doc.linearGradient(e.x, e.y, g.angle === 90 ? e.x : e.x + e.w, g.angle === 0 ? e.y : e.y + e.h);
                    grad.stop(0, e.fill);
                    grad.stop(1, g.to);
                    withOpacity(doc, e.opacity, () => { shape().fill(grad); });
                }
                else if (e.fill)
                    withOpacity(doc, e.opacity, () => { shape().fill(e.fill); });
                if (e.stroke) {
                    shape().lineWidth(e.stroke.width);
                    if (e.stroke.dash)
                        doc.dash(4, { space: 3 });
                    doc.stroke(e.stroke.color);
                    doc.undash();
                }
                return;
            }
        case 'polygon': {
            const [first, ...rest] = e.points;
            if (!first)
                return;
            doc.moveTo(first[0], first[1]);
            for (const [x, y] of rest)
                doc.lineTo(x, y);
            doc.closePath().fill(e.fill);
            return;
        }
        case 'line':
            if (e.dash)
                doc.dash(4, { space: 3 });
            doc.moveTo(e.x1, e.y1).lineTo(e.x2, e.y2).lineWidth(e.width).stroke(e.color);
            if (e.dash)
                doc.undash();
            return;
        case 'ellipse': {
            const shape = () => doc.ellipse(e.x + e.w / 2, e.y + e.h / 2, e.w / 2, e.h / 2);
            if (e.fill)
                withOpacity(doc, e.opacity, () => { shape().fill(e.fill); });
            if (e.stroke)
                shape().lineWidth(e.stroke.width).stroke(e.stroke.color);
            return;
        }
        case 'path': {
            const paint = () => {
                if (e.fill)
                    tracePath(doc, e.commands).fill(e.fill);
                if (e.stroke)
                    tracePath(doc, e.commands).lineWidth(e.stroke.width).lineJoin('round').lineCap('round').stroke(e.stroke.color);
            };
            if (e.opacity === undefined || e.opacity >= 1) {
                paint();
                return;
            }
            doc.save();
            doc.opacity(e.opacity);
            paint();
            doc.restore();
            return;
        }
        case 'polyline': {
            const [first, ...rest] = e.points;
            if (!first)
                return;
            doc.moveTo(first[0], first[1]);
            for (const [x, y] of rest)
                doc.lineTo(x, y);
            doc.lineWidth(e.width).lineJoin('round').lineCap('round').stroke(e.color);
            return;
        }
        case 'circle':
            doc.circle(e.cx, e.cy, e.r).fill(e.fill);
            return;
        case 'chart':
        case 'table':
            for (const p of e.parts)
                draw(doc, p);
            return;
        case 'image': {
            const img = (0, paint_images_1.imageFor)(e, images);
            const size = img && (0, paint_images_1.imageSize)(img);
            if (!img || !size)
                return; // the layout's placeholder stays showing
            const r = (0, paint_images_1.fitRect)(e, size);
            doc.save();
            (e.radius ? doc.roundedRect(e.x, e.y, e.w, e.h, e.radius) : doc.rect(e.x, e.y, e.w, e.h)).clip();
            doc.image(Buffer.from(img.data), r.x, r.y, { width: r.w, height: r.h });
            doc.restore();
            return;
        }
    }
}
/** Paints every scene to one PDF and resolves with its bytes. */
async function paintPdf(layout, options) {
    const faces = [...new Set(layout.scenes.flatMap(layoutDeck_1.sceneFaces))].sort();
    (0, fonts_1.assertFacesAvailable)(faces, options.fonts, 'paintPdf');
    const Doc = loadPdfkit();
    const size = [layout.stage.width, layout.stage.height];
    const title = options.title ?? layout.scenes[0]?.title ?? 'Deck';
    return new Promise((resolve, reject) => {
        const doc = new Doc({
            size, margin: 0, autoFirstPage: false, pdfVersion: '1.7', displayTitle: true, lang: 'en',
            compress: options.compress ?? true,
            info: { Title: title, Subject: options.subject ?? title, ...(options.creationDate ? { CreationDate: options.creationDate, ModDate: options.creationDate } : {}) },
        });
        const chunks = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        try {
            for (const face of faces) {
                const [family, style] = face.split('|');
                doc.registerFont(fontName(family, style), options.fonts[family][style]);
            }
            layout.scenes.forEach((scene) => {
                doc.addPage({ size, margin: 0 });
                doc.outline.addItem(`${scene.index + 1}. ${scene.title}`);
                doc.rect(0, 0, size[0], size[1]).fill(scene.background);
                for (const e of scene.elements)
                    draw(doc, e, options.images);
            });
            doc.end();
        }
        catch (err) {
            reject(err);
        }
    });
}
//# sourceMappingURL=paint-pdf.js.map