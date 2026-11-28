// `./deck/paint-pdf` (Node only): the scenes as a vector PDF with pdfkit.
//
// One page per scene at the stage size in points, text drawn at the measured
// baselines in embedded subset fonts (selectable, in reading order), a
// bookmark per slide, links where a paragraph has one, charts as vector paths.

import { assertFacesAvailable, type FontFileSet } from './fonts';
import { sceneFaces } from './layout/layoutDeck';
import type { DeckLayout, DrawnElement, SceneElement, TextElement } from './layout/scene';
import type { PathCommand } from './layout/path';
import { fitRect, imageFor, imageSize, type DeckImageSet } from './paint-images';

export const PDF_CONTENT_TYPE = 'application/pdf';

export interface PaintPdfOptions {
  /** Font files for every family and style the scenes use (see `bundledFontFiles`). */
  fonts: FontFileSet;
  /** Document title (defaults to the first scene's title). */
  title?: string;
  subject?: string;
  /** Fixed creation date, for byte-stable output. */
  creationDate?: Date;
  /** Deflate content streams (default true). */
  compress?: boolean;
  /** Image bytes by asset id or URL (PNG or JPEG); an image without bytes leaves the layout's placeholder showing. */
  images?: DeckImageSet;
}

/* The slice of pdfkit this painter uses; pdfkit is an optional dependency loaded on first use. */
interface PdfDoc {
  on(event: 'data', cb: (chunk: Buffer) => void): void;
  on(event: 'end', cb: () => void): void;
  on(event: 'error', cb: (err: Error) => void): void;
  registerFont(name: string, src: string): PdfDoc;
  addPage(opts: { size: [number, number]; margin: number }): PdfDoc;
  outline: { addItem(title: string): unknown };
  rect(x: number, y: number, w: number, h: number): PdfDoc;
  roundedRect(x: number, y: number, w: number, h: number, r: number): PdfDoc;
  closePath(): PdfDoc;
  circle(x: number, y: number, r: number): PdfDoc;
  moveTo(x: number, y: number): PdfDoc;
  lineTo(x: number, y: number): PdfDoc;
  lineWidth(w: number): PdfDoc;
  lineJoin(j: string): PdfDoc;
  lineCap(c: string): PdfDoc;
  dash(len: number, opts: { space: number }): PdfDoc;
  undash(): PdfDoc;
  fill(color: string): PdfDoc;
  stroke(color: string): PdfDoc;
  fillAndStroke(fill: string, stroke: string): PdfDoc;
  strokeColor(color: string): PdfDoc;
  font(name: string): PdfDoc;
  fontSize(size: number): PdfDoc;
  fillColor(color: string): PdfDoc;
  text(text: string, x: number, y: number, opts: Record<string, unknown>): PdfDoc;
  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): PdfDoc;
  ellipse(x: number, y: number, rx: number, ry: number): PdfDoc;
  fillOpacity(o: number): PdfDoc;
  opacity(o: number): PdfDoc;
  linearGradient(x1: number, y1: number, x2: number, y2: number): { stop(offset: number, color: string): unknown };
  save(): PdfDoc;
  restore(): PdfDoc;
  clip(): PdfDoc;
  image(src: Buffer, x: number, y: number, opts: { width: number; height: number }): PdfDoc;
  end(): void;
}
type PdfDocCtor = new (opts: Record<string, unknown>) => PdfDoc;

let PDFDocument: PdfDocCtor | undefined;
function loadPdfkit(): PdfDocCtor {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  PDFDocument ??= require('pdfkit') as PdfDocCtor;
  return PDFDocument;
}

const fontName = (family: string, style: string): string => `${family}-${style}`;

function drawLines(doc: PdfDoc, t: TextElement, dx: number, dy: number, shadow: boolean): void {
  const base = fontName(t.font.embedded, t.style);
  for (const p of t.paragraphs) {
    p.lines.forEach((l, i) => {
      const y = t.y + l.baseline + dy;
      const opts: Record<string, unknown> = { lineBreak: false, baseline: 'alphabetic', characterSpacing: t.letterSpacing };
      doc.font(base).fontSize(t.size).fillColor(shadow ? t.shadow!.color : t.color);
      if (i === 0 && p.bullet) doc.text(p.bullet.char, t.x + dx, y, opts);
      if (!l.segments) {
        doc.text(l.text, t.x + l.dx + dx, y, p.link && !shadow ? { ...opts, link: p.link } : opts);
        return;
      }
      for (const s of l.segments) {
        const x = t.x + l.dx + s.dx + dx;
        const color = shadow ? t.shadow!.color : s.color ?? t.color;
        if (s.highlight && !shadow) doc.rect(x - 2, y - t.size * 0.86, s.width + 4, t.size * 1.12).fill(s.highlight);
        doc.font(s.bold ? fontName(t.font.embedded, 'bold') : base).fontSize(t.size);
        let paint: unknown = color;
        if (s.to && !shadow) {
          const g = doc.linearGradient(x, 0, x + s.width, 0);
          g.stop(0, color); g.stop(1, s.to);
          paint = g;
        }
        if (s.outline && !shadow) {
          doc.lineWidth(Math.max(1, t.size * 0.035)).strokeColor(color);
          doc.text(s.text, x, y, { ...opts, stroke: true, fill: false });
        } else {
          (doc.fillColor as (c: unknown) => PdfDoc)(paint);
          doc.text(s.text, x, y, opts);
        }
        if (s.underline && !shadow) doc.rect(x, y + t.size * 0.09, s.width, Math.max(1, t.size * 0.06)).fill(color);
      }
    });
  }
}

function drawText(doc: PdfDoc, t: TextElement): void {
  if (t.shadow) {
    // PDF has no blur: a soft offset copy at the shadow's opacity.
    doc.save();
    doc.fillOpacity(t.shadow.opacity * 0.8);
    drawLines(doc, t, t.shadow.dx, t.shadow.dy, true);
    doc.restore();
  }
  drawLines(doc, t, 0, 0, false);
}

function tracePath(doc: PdfDoc, cmds: readonly PathCommand[]): PdfDoc {
  for (const c of cmds) {
    if (c.op === 'M') doc.moveTo(c.x, c.y);
    else if (c.op === 'L') doc.lineTo(c.x, c.y);
    else if (c.op === 'C') doc.bezierCurveTo(c.x1, c.y1, c.x2, c.y2, c.x, c.y);
    else doc.closePath();
  }
  return doc;
}

function withOpacity(doc: PdfDoc, opacity: number | undefined, paint: () => void): void {
  if (opacity === undefined || opacity >= 1) { paint(); return; }
  doc.save();
  doc.fillOpacity(opacity);
  paint();
  doc.restore();
}

function draw(doc: PdfDoc, e: SceneElement | DrawnElement, images?: DeckImageSet): void {
  switch (e.kind) {
    case 'text': drawText(doc, e); return;
    case 'rect':
    {
      const shape = (): PdfDoc => (e.radius ? doc.roundedRect(e.x, e.y, e.w, e.h, e.radius) : doc.rect(e.x, e.y, e.w, e.h));
      if (e.fill && e.gradient) {
        const g = e.gradient;
        const grad = doc.linearGradient(e.x, e.y, g.angle === 90 ? e.x : e.x + e.w, g.angle === 0 ? e.y : e.y + e.h);
        grad.stop(0, e.fill);
        grad.stop(1, g.to);
        withOpacity(doc, e.opacity, () => { shape().fill(grad as unknown as string); });
      } else if (e.fill) withOpacity(doc, e.opacity, () => { shape().fill(e.fill!); });
      if (e.stroke) {
        shape().lineWidth(e.stroke.width);
        if (e.stroke.dash) doc.dash(4, { space: 3 });
        doc.stroke(e.stroke.color);
        doc.undash();
      }
      return;
    }
    case 'polygon': {
      const [first, ...rest] = e.points;
      if (!first) return;
      doc.moveTo(first[0], first[1]);
      for (const [x, y] of rest) doc.lineTo(x, y);
      doc.closePath().fill(e.fill);
      return;
    }
    case 'line':
      if (e.dash) doc.dash(4, { space: 3 });
      doc.moveTo(e.x1, e.y1).lineTo(e.x2, e.y2).lineWidth(e.width).stroke(e.color);
      if (e.dash) doc.undash();
      return;
    case 'ellipse': {
      const shape = (): PdfDoc => doc.ellipse(e.x + e.w / 2, e.y + e.h / 2, e.w / 2, e.h / 2);
      if (e.fill) withOpacity(doc, e.opacity, () => { shape().fill(e.fill!); });
      if (e.stroke) shape().lineWidth(e.stroke.width).stroke(e.stroke.color);
      return;
    }
    case 'path': {
      const paint = (): void => {
        if (e.fill) tracePath(doc, e.commands).fill(e.fill);
        if (e.stroke) tracePath(doc, e.commands).lineWidth(e.stroke.width).lineJoin('round').lineCap('round').stroke(e.stroke.color);
      };
      if (e.opacity === undefined || e.opacity >= 1) { paint(); return; }
      doc.save();
      doc.opacity(e.opacity);
      paint();
      doc.restore();
      return;
    }
    case 'polyline': {
      const [first, ...rest] = e.points;
      if (!first) return;
      doc.moveTo(first[0], first[1]);
      for (const [x, y] of rest) doc.lineTo(x, y);
      doc.lineWidth(e.width).lineJoin('round').lineCap('round').stroke(e.color);
      return;
    }
    case 'circle': doc.circle(e.cx, e.cy, e.r).fill(e.fill); return;
    case 'chart':
    case 'table':
      for (const p of e.parts) draw(doc, p);
      return;
    case 'image': {
      const img = imageFor(e, images);
      const size = img && imageSize(img);
      if (!img || !size) return; // the layout's placeholder stays showing
      const r = fitRect(e, size);
      doc.save();
      (e.radius ? doc.roundedRect(e.x, e.y, e.w, e.h, e.radius) : doc.rect(e.x, e.y, e.w, e.h)).clip();
      doc.image(Buffer.from(img.data), r.x, r.y, { width: r.w, height: r.h });
      doc.restore();
      return;
    }
  }
}

/** Paints every scene to one PDF and resolves with its bytes. */
export async function paintPdf(layout: DeckLayout, options: PaintPdfOptions): Promise<Buffer> {
  const faces = [...new Set(layout.scenes.flatMap(sceneFaces))].sort();
  assertFacesAvailable(faces, options.fonts, 'paintPdf');
  const Doc = loadPdfkit();
  const size: [number, number] = [layout.stage.width, layout.stage.height];
  const title = options.title ?? layout.scenes[0]?.title ?? 'Deck';
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new Doc({
      size, margin: 0, autoFirstPage: false, pdfVersion: '1.7', displayTitle: true, lang: 'en',
      compress: options.compress ?? true,
      info: { Title: title, Subject: options.subject ?? title, ...(options.creationDate ? { CreationDate: options.creationDate, ModDate: options.creationDate } : {}) },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      for (const face of faces) {
        const [family, style] = face.split('|') as [string, 'regular'];
        doc.registerFont(fontName(family, style), options.fonts[family]![style]!);
      }
      layout.scenes.forEach((scene) => {
        doc.addPage({ size, margin: 0 });
        doc.outline.addItem(`${scene.index + 1}. ${scene.title}`);
        doc.rect(0, 0, size[0], size[1]).fill(scene.background);
        for (const e of scene.elements) draw(doc, e, options.images);
      });
      doc.end();
    } catch (err) {
      reject(err as Error);
    }
  });
}
