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
//
// Shapes are native too: ellipses, rounded rectangles, and every path (icons,
// chevrons, funnel stages) as a custom geometry, so a designer can recolour or
// edit any of them. A gradient is written as a native gradFill: pptxgenjs has
// no gradient option, so the shape is named `Gradient <from> <to> <angle>` and
// its solid fill is swapped for the gradient after writing. Images are embedded
// with a cover crop (srcRect), from the bytes the host passes in `images`.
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
exports.applyRunEffects = applyRunEffects;
exports.applyGradients = applyGradients;
exports.paintPptx = paintPptx;
const PptxGenJSModule = __importStar(require("pptxgenjs"));
const paint_images_1 = require("./paint-images");
const loaded = PptxGenJSModule.default;
const PptxGenJS = (typeof loaded === 'function' ? loaded : loaded.default);
exports.PPTX_SCENE_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const inch = (pt) => pt / 72;
const bare = (color) => color.replace('#', '').toUpperCase();
/** pptxgenjs run options for a styled piece; gradient and outline-only carry a `lang` sentinel that applyRunEffects rewrites. */
function runOptions(r) {
    return {
        ...(r.bold ? { bold: true } : {}),
        ...(r.color ? { color: bare(r.color) } : {}),
        ...(r.underline ? { underline: { style: 'sng' } } : {}),
        ...(r.highlight ? { highlight: bare(r.highlight) } : {}),
        ...(r.outline ? { outline: { size: 1, color: bare(r.color ?? '#000000') }, lang: 'x-outline' } : {}),
        ...(r.to && r.color ? { lang: `x-grad-${bare(r.color)}-${bare(r.to)}` } : {}),
    };
}
function addText(slide, t) {
    const last = t.paragraphs.length - 1;
    const runs = t.paragraphs.flatMap((p, i) => {
        const para = {
            ...(p.bullet ? { bullet: { code: '2022', indent: p.bullet.indent } } : {}),
            ...(p.spaceBefore ? { paraSpaceBefore: p.spaceBefore } : {}),
            ...(p.link ? { hyperlink: { url: p.link } } : {}),
        };
        const pieces = p.runs?.length ? p.runs : [{ text: p.text }];
        return pieces.map((r, j) => ({
            text: r.text,
            options: { ...para, ...runOptions(r), breakLine: i < last && j === pieces.length - 1 },
        }));
    });
    const sh = t.shadow;
    slide.addText(runs, {
        x: inch(t.x), y: inch(t.y), w: inch(t.w), h: inch(t.h),
        fontFace: t.font.office, fontSize: t.size,
        bold: t.style === 'bold', italic: t.style === 'italic',
        color: bare(t.color),
        margin: 0, valign: 'top', align: t.align,
        lineSpacing: t.lineHeight,
        ...(t.letterSpacing ? { charSpacing: t.letterSpacing } : {}),
        ...(sh ? { shadow: { type: 'outer', blur: sh.blur, offset: Math.hypot(sh.dx, sh.dy), angle: Math.round((Math.atan2(sh.dy, sh.dx) * 180) / Math.PI), color: bare(sh.color), opacity: sh.opacity } } : {}),
        fit: 'shrink',
    });
}
/**
 * Turns the run sentinels into native DrawingML: `x-grad-FROM-TO` swaps the
 * run's solid fill for a gradient, `x-outline` swaps it for no fill (the
 * outline stays). Both restore lang="en-US".
 */
function applyRunEffects(xml) {
    return xml.replace(/<a:rPr\b[^>]*lang="x-(grad-([0-9A-F]{6})-([0-9A-F]{6})|outline)"[^>]*>(?:(?!<\/a:rPr>)[\s\S])*<\/a:rPr>/g, (rpr, _k, from, to) => {
        const fill = from && to
            ? `<a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="${from}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${to}"/></a:gs></a:gsLst><a:lin ang="0" scaled="0"/></a:gradFill>`
            : '<a:noFill/>';
        const out = rpr.replace(/lang="x-[^"]*"(?: altLang="en-US")?/, 'lang="en-US"');
        // The glyph fill follows the outline's <a:ln>, which has a fill of its own.
        const cut = out.includes('</a:ln>') ? out.indexOf('</a:ln>') + '</a:ln>'.length : 0;
        return out.slice(0, cut) + out.slice(cut).replace(/<a:solidFill>(?:(?!<\/a:solidFill>)[\s\S])*<\/a:solidFill>/, fill);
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
const transparency = (opacity) => (opacity !== undefined && opacity < 1 ? { transparency: Math.round((1 - opacity) * 100) } : {});
function addPath(slide, e) {
    // Custom geometry points are inches from the shape's own origin.
    const w = Math.max(e.w, 0.01);
    const h = Math.max(e.h, 0.01);
    const X = (v) => inch(v - e.x);
    const Y = (v) => inch(v - e.y);
    const t = e.opacity !== undefined && e.opacity < 1 ? Math.round((1 - e.opacity) * 100) : 0;
    const points = e.commands.map((c) => {
        switch (c.op) {
            case 'M': return { x: X(c.x), y: Y(c.y), moveTo: true };
            case 'L': return { x: X(c.x), y: Y(c.y) };
            case 'C': return { x: X(c.x), y: Y(c.y), curve: { type: 'cubic', x1: X(c.x1), y1: Y(c.y1), x2: X(c.x2), y2: Y(c.y2) } };
            default: return { close: true };
        }
    });
    slide.addShape('custGeom', {
        x: inch(e.x), y: inch(e.y), w: inch(w), h: inch(h), points,
        objectName: e.icon ? `Icon ${e.icon}` : e.graphic ? `Graphic ${e.graphic}` : 'Shape',
        fill: e.fill ? { color: bare(e.fill), ...(t ? { transparency: t } : {}) } : { type: 'none' },
        line: e.stroke ? { color: bare(e.stroke.color), width: e.stroke.width, ...(t ? { transparency: t } : {}) } : { type: 'none' },
    });
}
function addImage(slide, e, images) {
    const img = (0, paint_images_1.imageFor)(e, images);
    const size = img && (0, paint_images_1.imageSize)(img);
    if (!img || !size)
        return; // the layout's placeholder stays showing
    // pptxgenjs crops to cover from the image's own w/h ratio and the sizing box.
    const s = Math.max(e.w / size.width, e.h / size.height);
    slide.addImage({
        data: `${img.type};base64,${(0, paint_images_1.base64)(img.data)}`,
        x: inch(e.x), y: inch(e.y), w: inch(size.width * s), h: inch(size.height * s),
        sizing: { type: e.fit, w: inch(e.w), h: inch(e.h) },
        altText: e.alt,
        ...(e.radius && e.radius >= Math.min(e.w, e.h) / 2 - 0.01 ? { rounding: true } : {}),
    });
}
function addElement(pptx, slide, e, images) {
    switch (e.kind) {
        case 'text':
            addText(slide, e);
            return;
        case 'rect':
            slide.addShape(e.radius ? 'roundRect' : 'rect', {
                x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h),
                // pptxgenjs 4.0.1 writes rectRadius (inches) as adj = r / min(w, h), whatever its typings say.
                ...(e.radius ? { rectRadius: inch(e.radius) } : {}),
                ...(e.fill && e.gradient ? { objectName: `Gradient ${bare(e.fill)} ${bare(e.gradient.to)} ${e.gradient.angle}` } : {}),
                fill: e.fill ? { color: bare(e.fill), ...transparency(e.opacity) } : { type: 'none' },
                line: e.stroke ? { color: bare(e.stroke.color), width: e.stroke.width, ...(e.stroke.dash ? { dashType: 'dash' } : {}) } : { type: 'none' },
            });
            return;
        case 'line':
            slide.addShape('line', {
                x: inch(Math.min(e.x1, e.x2)), y: inch(Math.min(e.y1, e.y2)), w: inch(Math.abs(e.x2 - e.x1)), h: inch(Math.abs(e.y2 - e.y1)),
                flipV: (e.x2 - e.x1) * (e.y2 - e.y1) < 0,
                line: { color: bare(e.color), width: e.width, ...(e.dash ? { dashType: 'dash' } : {}) },
            });
            return;
        case 'ellipse':
            slide.addShape('ellipse', {
                x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h),
                fill: e.fill ? { color: bare(e.fill), ...transparency(e.opacity) } : { type: 'none' },
                line: e.stroke ? { color: bare(e.stroke.color), width: e.stroke.width } : { type: 'none' },
            });
            return;
        case 'path':
            addPath(slide, e);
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
        case 'image':
            addImage(slide, e, images);
            return;
    }
}
/** Swaps the solid fill of each shape named `Gradient <from> <to> <angle>` for a native linear gradient. */
function applyGradients(xml) {
    return xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<\/p:sp>/g, (sp) => {
        const m = /name="Gradient ([0-9A-F]{6}) ([0-9A-F]{6}) (\d+)"/.exec(sp);
        if (!m)
            return sp;
        const [, from, to, angle] = m;
        const grad = `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="${from}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${to}"/></a:gs></a:gsLst><a:lin ang="${Number(angle) * 60000}" scaled="0"/></a:gradFill>`;
        return sp.replace(/<a:solidFill><a:srgbClr val="[0-9A-F]{6}"(?:\/>|>(?:(?!<\/a:srgbClr>)[\s\S])*<\/a:srgbClr>)<\/a:solidFill>/, grad);
    });
}
/** Writes kern="100" on every slide text run that has no kern attribute, and the native gradients. */
async function applyKerningPolicy(bytes) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(bytes);
    for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort()) {
        const xml = await zip.file(name).async('string');
        zip.file(name, applyRunEffects(applyGradients(xml.replace(/<a:rPr\b(?![^>]*\bkern=)/g, '<a:rPr kern="100"'))));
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
            addElement(pptx, slide, e, options.images);
        if (scene.notes)
            slide.addNotes(scene.notes);
    }
    const out = await pptx.write({ outputType: 'nodebuffer' });
    return applyKerningPolicy(Buffer.isBuffer(out) ? out : Buffer.from(out));
}
//# sourceMappingURL=paint-pptx.js.map