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

import * as PptxGenJSModule from 'pptxgenjs';
import type { ChartElement, DeckLayout, SceneElement, TableElement, TextElement } from './layout/scene';

// Resolve the pptxgenjs class under both CommonJS and NodeNext typings (as renderPptx does).
type LoadedPptx = typeof PptxGenJSModule.default;
type PptxGenJSClass = LoadedPptx extends { default: infer C } ? C : LoadedPptx;
const loaded = PptxGenJSModule.default as unknown as { default?: PptxGenJSClass } | PptxGenJSClass;
const PptxGenJS: PptxGenJSClass = (typeof loaded === 'function' ? loaded : loaded.default) as PptxGenJSClass;
type Pptx = InstanceType<PptxGenJSClass>;
type Slide = ReturnType<Pptx['addSlide']>;

export const PPTX_SCENE_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export interface PaintPptxOptions {
  title?: string;
  subject?: string;
}

const inch = (pt: number): number => pt / 72;
const bare = (color: string): string => color.replace('#', '').toUpperCase();

function addText(slide: Slide, t: TextElement): void {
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

function addChart(pptx: Pptx, slide: Slide, c: ChartElement): void {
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
  slide.addChart(
    c.chartKind === 'line' ? pptx.ChartType.line : pptx.ChartType.bar,
    c.series.map((s) => ({ name: s.name, labels: c.labels, values: s.values })),
    {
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
      ...(c.chartKind === 'stacked-bar' ? { barGrouping: 'stacked' as const, barOverlapPct: 100 } : {}),
    },
  );
}

function addTable(slide: Slide, t: TableElement): void {
  const none = { type: 'none' as const };
  const rule = { type: 'solid' as const, pt: 0.75, color: bare(t.ruleColor) };
  const rows = t.rows.map((r) => r.cells.map((c) => ({
    text: c.text,
    options: {
      bold: c.style === 'bold', italic: c.style === 'italic', color: bare(c.color),
      border: [none, none, rule, none] as [typeof none, typeof none, typeof rule, typeof none],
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

function addElement(pptx: Pptx, slide: Slide, e: SceneElement): void {
  switch (e.kind) {
    case 'text': addText(slide, e); return;
    case 'rect':
      slide.addShape(e.radius ? 'roundRect' : 'rect', {
        x: inch(e.x), y: inch(e.y), w: inch(e.w), h: inch(e.h),
        // pptxgenjs 4.0.1 writes rectRadius (inches) as adj = r / min(w, h), whatever its typings say.
        ...(e.radius ? { rectRadius: inch(e.radius) } : {}),
        fill: e.fill ? { color: bare(e.fill) } : { type: 'none' },
        line: e.stroke ? { color: bare(e.stroke.color), width: e.stroke.width, ...(e.stroke.dash ? { dashType: 'dash' as const } : {}) } : { type: 'none' },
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
        const [x1, y1] = e.points[i - 1]!;
        const [x2, y2] = e.points[i]!;
        addElement(pptx, slide, { kind: 'line', x1, y1, x2, y2, color: e.color, width: e.width });
      }
      return;
    case 'circle':
      slide.addShape('ellipse', { x: inch(e.cx - e.r), y: inch(e.cy - e.r), w: inch(2 * e.r), h: inch(2 * e.r), fill: { color: bare(e.fill) }, line: { type: 'none' } });
      return;
    case 'chart': addChart(pptx, slide, e); return;
    case 'table': addTable(slide, e); return;
    case 'image': return; // no bytes ride the scene yet; the layout draws the frame and caption
  }
}

interface ZipFile { async(type: 'string'): Promise<string> }
interface Zip {
  files: Record<string, unknown>;
  file(name: string): ZipFile | null;
  file(name: string, data: string): Zip;
  generateAsync(opts: { type: 'nodebuffer'; compression: 'DEFLATE' }): Promise<Buffer>;
}
interface JSZipStatic { loadAsync(data: Buffer): Promise<Zip> }

/** Writes kern="100" on every slide text run that has no kern attribute. */
async function applyKerningPolicy(bytes: Buffer): Promise<Buffer> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const JSZip = require('jszip') as JSZipStatic;
  const zip = await JSZip.loadAsync(bytes);
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort()) {
    const xml = await zip.file(name)!.async('string');
    zip.file(name, xml.replace(/<a:rPr\b(?![^>]*\bkern=)/g, '<a:rPr kern="100"'));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/** Paints every scene into one .pptx and resolves with its bytes. */
export async function paintPptx(layout: DeckLayout, options: PaintPptxOptions = {}): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'DECK_SCENE', width: inch(layout.stage.width), height: inch(layout.stage.height) });
  pptx.layout = 'DECK_SCENE';
  const title = options.title ?? layout.scenes[0]?.title ?? 'Deck';
  pptx.title = title;
  pptx.subject = options.subject ?? title;
  for (const scene of layout.scenes) {
    const slide = pptx.addSlide();
    slide.background = { color: bare(scene.background) };
    for (const e of scene.elements) addElement(pptx, slide, e);
    if (scene.notes) slide.addNotes(scene.notes);
  }
  const out = await pptx.write({ outputType: 'nodebuffer' });
  return applyKerningPolicy(Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer));
}
