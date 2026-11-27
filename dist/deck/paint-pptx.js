"use strict";
// `./deck/paint-pptx` (Node only): the scenes as an editable PowerPoint file.
//
// Each text element becomes one text box holding its paragraphs UNBROKEN, so
// the text stays editable; everything that decides where PowerPoint breaks the
// lines is written explicitly: the office font family, the size, zero insets,
// an exact line pitch (spcPts), a hanging bullet indent and space before each
// paragraph. With a metric-compatible font pair PowerPoint should then break
// where layout did. `fit: shrink` (normAutofit) stays on only as a safety net.
//
// Kerning policy: layout measures with kerning on, so every run is written with
// kern="100" (kern from 1 pt up) instead of leaving PowerPoint to its default.
// pptxgenjs writes kern="0" on letter-spaced runs (the eyebrow) and that is kept.
//
// Charts and tables are native and editable, built from the data plus every
// decision layout pinned (axis range and step, label skip, fonts, row heights).
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PPTX_SCENE_CONTENT_TYPE = void 0;
exports.paintPptx = paintPptx;
const PptxGenJSModule = __importStar(require("pptxgenjs"));
const loaded = PptxGenJSModule.default;
const PptxGenJS = (typeof loaded === 'function' ? loaded : loaded.default);
exports.PPTX_SCENE_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const inch = (pt) => pt / 72;
const bare = (color) => color.replace('#', '').toUpperCase();
function addText(slide, t) {
    const last = t.paragraphs.length - 1;
    const runs = t.paragraphs.map((p, i) => ({
        text: p.text,
        options: {
            breakLine: i < last,
            ...(p.bullet ? { bullet: { code: '2022', indent: p.bullet.indent } } : {}),
            ...(p.spaceBefore ? { paraSpaceBefore: p.spaceBefore } : {}),
            ...(p.link ? { hyperlink: { url: p.link } } : {}),
        },
    }));
    slide.addText(runs, {
        x: inch(t.x), y: inch(t.y), w: inch(t.w), h: inch(t.h),
        fontFace: t.font.office, fontSize: t.size,
        bold: t.style === 'bold', italic: t.style === 'italic',
        color: bare(t.color),
        margin: 0, valign: 'top', align: t.align,
        lineSpacing: t.lineHeight,
        ...(t.letterSpacing ? { charSpacing: t.letterSpacing } : {}),
        fit: 'shrink',
    });
}
function addChart(pptx, slide, c) {
    const face = c.font.office;
    const color = bare(c.textColor);
    if (c.chartKind === 'pie') {
        slide.addChart(pptx.ChartType.pie, c.series.map((s) => ({ name: s.name, labels: c.labels, values: s.values })), {
            x: inch(c.x), y: inch(c.y), w: inch(c.w), h: inch(c.h),
            chartColors: (c.pointColors ?? c.series.map((s) => s.color)).map(bare),
            showLegend: true, legendPos: 'r', legendFontFace: face, legendFontSize: c.fontSize, legendColor: color,
            showPercent: true, showValue: false, dataLabelFontFace: face, dataLabelFontSize: c.fontSize, firstSliceAng: 0,
        });
        return;
    }
    slide.addChart(c.chartKind === 'line' ? pptx.ChartType.line : pptx.ChartType.bar, c.series.map((s) => ({ name: s.name, labels: c.labels, values: s.values })), {
        x: inch(c.x), y: inch(c.y), w: inch(c.w), h: inch(c.h),
        chartColors: c.series.map((s) => bare(s.color)),
        showLegend: c.legend, legendPos: 'b', legendFontFace: face, legendFontSize: c.fontSize, legendColor: color,
        showValue: false, dataLabelFontFace: face, dataLabelFontSize: c.fontSize,
        catAxisLabelFontFace: face, valAxisLabelFontFace: face,
        catAxisLabelFontSize: c.fontSize, valAxisLabelFontSize: c.fontSize,
        catAxisLabelColor: color, valAxisLabelColor: color,
        catAxisLabelFrequency: String(c.labelEvery),
        valAxisMinVal: c.axis.min, valAxisMaxVal: c.axis.max, valAxisMajorUnit: c.axis.step,
        catAxisLineShow: false, valAxisLineShow: false,
        lineSize: c.lineWidth, lineDataSymbol: 'circle', lineDataSymbolSize: 8,
        barGapWidthPct: 60,
        ...(c.chartKind === 'stacked-bar' ? { barGrouping: 'stacked', barOverlapPct: 100 } : {}),
    });
}
function addTable(slide, t) {
    const none = { type: 'none' };
    const rule = { type: 'solid', pt: 0.75, color: bare(t.ruleColor) };
    const rows = t.rows.map((r) => r.cells.map((c) => ({
        text: c.text,
        options: {
            bold: c.style === 'bold', italic: c.style === 'italic', color: bare(c.color),
            border: [none, none, rule, none],
            ...(r.fill ? { fill: { color: bare(r.fill) } } : {}),
            ...(c.link ? { hyperlink: { url: c.link } } : {}),
        },
    })));
    slide.addTable(rows, {
        x: inch(t.x), y: inch(t.y), w: inch(t.w),
        colW: t.columns.map(inch), rowH: t.rows.map((r) => inch(r.height)),
        fontFace: t.font.office, fontSize: t.fontSize,
        // pptxgenjs 4.0.1 reads table cell margins in inches (text-box margins are points).
        margin: inch(t.padding), valign: 'top',
    });
}
function addElement(pptx, slide, e) {
    switch (e.kind) {
        case 'text':
            addText(slide, e);
            return;
        case 'rect':
            slide.addShape(e.radius ? 'roundRect' : 'rect', {
                x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h),
                // pptxgenjs 4.0.1 writes rectRadius (inches) as adj = r / min(w, h), whatever its typings say.
                ...(e.radius ? { rectRadius: inch(e.radius) } : {}),
                fill: e.fill ? { color: bare(e.fill) } : { type: 'none' },
                line: e.stroke ? { color: bare(e.stroke.color), width: e.stroke.width, ...(e.stroke.dash ? { dashType: 'dash' } : {}) } : { type: 'none' },
            });
            return;
        case 'line':
            slide.addShape('line', {
                x: inch(Math.min(e.x1, e.x2)), y: inch(Math.min(e.y1, e.y2)), w: inch(Math.abs(e.x2 - e.x1)), h: inch(Math.abs(e.y2 - e.y1)),
                flipV: (e.x2 - e.x1) * (e.y2 - e.y1) < 0,
                line: { color: bare(e.color), width: e.width },
            });
            return;
        case 'polyline':
            for (let i = 1; i < e.points.length; i += 1) {
                const [x1, y1] = e.points[i - 1];
                const [x2, y2] = e.points[i];
                addElement(pptx, slide, { kind: 'line', x1, y1, x2, y2, color: e.color, width: e.width });
            }
            return;
        case 'circle':
            slide.addShape('ellipse', { x: inch(e.cx - e.r), y: inch(e.cy - e.r), w: inch(2 * e.r), h: inch(2 * e.r), fill: { color: bare(e.fill) }, line: { type: 'none' } });
            return;
        case 'chart':
            addChart(pptx, slide, e);
            return;
        case 'table':
            addTable(slide, e);
            return;
        case 'image': return; // no bytes ride the scene yet; the layout draws the frame and caption
    }
}
/** Writes kern="100" on every slide text run that has no kern attribute. */
async function applyKerningPolicy(bytes) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(bytes);
    for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort()) {
        const xml = await zip.file(name).async('string');
        zip.file(name, xml.replace(/<a:rPr\b(?![^>]*\bkern=)/g, '<a:rPr kern="100"'));
    }
    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
/** Paints every scene into one .pptx and resolves with its bytes. */
async function paintPptx(layout, options = {}) {
    const pptx = new PptxGenJS();
    pptx.defineLayout({ name: 'DECK_SCENE', width: inch(layout.stage.width), height: inch(layout.stage.height) });
    pptx.layout = 'DECK_SCENE';
    const title = options.title ?? layout.scenes[0]?.title ?? 'Deck';
    pptx.title = title;
    pptx.subject = options.subject ?? title;
    for (const scene of layout.scenes) {
        const slide = pptx.addSlide();
        slide.background = { color: bare(scene.background) };
        for (const e of scene.elements)
            addElement(pptx, slide, e);
        if (scene.notes)
            slide.addNotes(scene.notes);
    }
    const out = await pptx.write({ outputType: 'nodebuffer' });
    return applyKerningPolicy(Buffer.isBuffer(out) ? out : Buffer.from(out));
}
//# sourceMappingURL=paint-pptx.js.map