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
exports.PDF_CONTENT_TYPE = 'application/pdf';
let PDFDocument;
function loadPdfkit() {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    PDFDocument ??= require('pdfkit');
    return PDFDocument;
}
const fontName = (family, style) => `${family}-${style}`;
function drawText(doc, t) {
    doc.font(fontName(t.font.embedded, t.style)).fontSize(t.size).fillColor(t.color);
    for (const p of t.paragraphs) {
        p.lines.forEach((l, i) => {
            const opts = { lineBreak: false, baseline: 'alphabetic', characterSpacing: t.letterSpacing };
            if (i === 0 && p.bullet)
                doc.text(p.bullet.char, t.x, t.y + l.baseline, opts);
            doc.text(l.text, t.x + l.dx, t.y + l.baseline, p.link ? { ...opts, link: p.link } : opts);
        });
    }
}
function draw(doc, e) {
    switch (e.kind) {
        case 'text':
            drawText(doc, e);
            return;
        case 'rect':
            {
                const shape = () => (e.radius ? doc.roundedRect(e.x, e.y, e.w, e.h, e.radius) : doc.rect(e.x, e.y, e.w, e.h));
                if (e.fill)
                    shape().fill(e.fill);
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
            doc.moveTo(e.x1, e.y1).lineTo(e.x2, e.y2).lineWidth(e.width).stroke(e.color);
            return;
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
        case 'image':
            return; // no bytes ride the scene yet; the layout draws the frame and caption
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
                    draw(doc, e);
            });
            doc.end();
        }
        catch (err) {
            reject(err);
        }
    });
}
//# sourceMappingURL=paint-pdf.js.map