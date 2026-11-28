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

import { escapeXml } from './renderSlideSvg';
import type { DeckLayout, DrawnElement, ImageElement, Scene, SceneElement, TextElement } from './layout/scene';
import { pathData } from './layout/path';
import { base64, fitRect, imageFor, imageSize, type DeckImageSet } from './paint-images';

export interface PaintSvgOptions {
  /** Image bytes by asset id or URL; drawn as embedded data. Absent: images are not drawn (the placeholder shows). */
  images?: DeckImageSet;
}

/** Per-document state: gradient and clip ids. */
interface Doc { defs: string[]; next: number; images?: DeckImageSet }
import { STAGE_HEIGHT, STAGE_WIDTH } from './layout/scene';

export const SVG_SCENE_CONTENT_TYPE = 'image/svg+xml';

const n = (v: number): string => String(Math.round(v * 100) / 100 || 0);
const attr = (v: string): string => escapeXml(v);
const WEIGHT = { regular: 400, bold: 700, italic: 400 } as const;

function text(t: TextElement): string {
  const font = [
    `font-family="${attr(t.font.embedded)}"`,
    `font-size="${n(t.size)}"`,
    `font-weight="${WEIGHT[t.style]}"`,
    t.style === 'italic' ? 'font-style="italic"' : '',
    `fill="${attr(t.color)}"`,
    t.letterSpacing ? `letter-spacing="${n(t.letterSpacing)}"` : '',
  ].filter(Boolean).join(' ');
  const out: string[] = [];
  for (const p of t.paragraphs) {
    p.lines.forEach((l, i) => {
      const y = n(t.y + l.baseline);
      if (i === 0 && p.bullet) out.push(`<text x="${n(t.x)}" y="${y}" ${font}>${escapeXml(p.bullet.char)}</text>`);
      out.push(`<text x="${n(t.x + l.dx)}" y="${y}" ${font} xml:space="preserve">${escapeXml(l.text)}</text>`);
    });
  }
  return out.join('');
}

function gradientFill(doc: Doc, from: string, g: { to: string; angle: 0 | 45 | 90 }): string {
  const id = `g${doc.next++}`;
  const [x2, y2] = g.angle === 0 ? [1, 0] : g.angle === 90 ? [0, 1] : [1, 1];
  doc.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${attr(from)}"/><stop offset="1" stop-color="${attr(g.to)}"/></linearGradient>`);
  return `url(#${id})`;
}

function image(doc: Doc, e: ImageElement): string {
  const img = imageFor(e, doc.images);
  const size = img && imageSize(img);
  if (!img || !size) return '';
  const id = `c${doc.next++}`;
  const r = fitRect(e, size);
  doc.defs.push(`<clipPath id="${id}"><rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}"${e.radius ? ` rx="${n(e.radius)}"` : ''}/></clipPath>`);
  return `<image x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" clip-path="url(#${id})" preserveAspectRatio="none" href="data:${img.type};base64,${base64(img.data)}"/>`;
}

function element(e: SceneElement | DrawnElement, doc: Doc): string {
  switch (e.kind) {
    case 'text': return text(e);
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
      return `<path d="${pathData(e.commands)}" ${fill}${stroke}/>`;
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
export function paintSceneSvg(scene: Scene, stage: { width: number; height: number } = { width: STAGE_WIDTH, height: STAGE_HEIGHT }, options: PaintSvgOptions = {}): string {
  const w = n(stage.width);
  const h = n(stage.height);
  const doc: Doc = { defs: [], next: 0, ...(options.images ? { images: options.images } : {}) };
  const body = scene.elements.map((e) => element(e, doc));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${attr(scene.title)}">`,
    `<title>${escapeXml(scene.title)}</title>`,
    ...(doc.defs.length ? [`<defs>${doc.defs.join('')}</defs>`] : []),
    `<rect width="${w}" height="${h}" fill="${attr(scene.background)}"/>`,
    ...body,
    '</svg>',
  ].join('');
}

/** Every scene of a laid-out deck, in order. */
export function paintSvg(layout: DeckLayout, options: PaintSvgOptions = {}): string[] {
  return layout.scenes.map((scene) => paintSceneSvg(scene, layout.stage, options));
}
