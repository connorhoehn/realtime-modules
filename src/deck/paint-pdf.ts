// `./deck/paint-pdf` (Node only): the scenes as a vector PDF with pdfkit.
//
// One page per scene at the stage size in points, text drawn at the measured
// baselines in embedded subset fonts (selectable, in reading order), a
// bookmark per slide, links where a paragraph has one, charts as vector paths.

import { assertFacesAvailable, type FontFileSet } from './fonts';
import { sceneFaces } from './layout/layoutDeck';
import type { DeckLayout, DrawnElement, SceneElement, TextElement } from './layout/scene';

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

function drawText(doc: PdfDoc, t: TextElement): void {
  doc.font(fontName(t.font.embedded, t.style)).fontSize(t.size).fillColor(t.color);
  for (const p of t.paragraphs) {
    p.lines.forEach((l, i) => {
      const opts: Record<string, unknown> = { lineBreak: false, baseline: 'alphabetic', characterSpacing: t.letterSpacing };
      if (i === 0 && p.bullet) doc.text(p.bullet.char, t.x, t.y + l.baseline, opts);
      doc.text(l.text, t.x + l.dx, t.y + l.baseline, p.link ? { ...opts, link: p.link } : opts);
    });
  }
}

function draw(doc: PdfDoc, e: SceneElement | DrawnElement): void {
  switch (e.kind) {
    case 'text': drawText(doc, e); return;
    case 'rect':
    {
      const shape = (): PdfDoc => (e.radius ? doc.roundedRect(e.x, e.y, e.w, e.h, e.radius) : doc.rect(e.x, e.y, e.w, e.h));
      if (e.fill) shape().fill(e.fill);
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
    case 'line': doc.moveTo(e.x1, e.y1).lineTo(e.x2, e.y2).lineWidth(e.width).stroke(e.color); return;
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
    case 'image':
      return; // no bytes ride the scene yet; the layout draws the frame and caption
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
        for (const e of scene.elements) draw(doc, e);
      });
      doc.end();
    } catch (err) {
      reject(err as Error);
    }
  });
}
