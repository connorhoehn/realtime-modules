// Setting text with real metrics: wrapping, the title rule and the body rule.

import type { Measurer } from './metrics';
import type { FontPair, FontStyle, Frame, LayoutFinding, RunLook, TextElement, TextLine, TextParagraph, TextRole, TextRun, TextSegment } from './scene';
import { RULES } from './rules';

/** Tolerance for "fits": a box that is exactly full fits. */
export const EPSILON = 1e-6;

/** Rounds to 0.01 pt (and turns -0 into 0) so scenes are stable and readable. */
export const r2 = (v: number): number => Math.round(v * 100) / 100 || 0;

/** Collapses runs of whitespace: both forms of a paragraph carry exactly this text. */
export function normalizeText(text: string): string {
  return text.split(/\s+/).filter(Boolean).join(' ');
}

/** Greedy wrap on spaces; a word wider than the line is broken between characters. */
export function wrapLine(width: (s: string) => number, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ').filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (width(candidate) <= maxWidth + EPSILON) { line = candidate; continue; }
    if (line) lines.push(line);
    if (width(word) <= maxWidth + EPSILON) { line = word; continue; }
    let rest = Array.from(word);
    while (rest.length > 1 && width(rest.join('')) > maxWidth + EPSILON) {
      let n = rest.length - 1;
      while (n > 1 && width(rest.slice(0, n).join('')) > maxWidth + EPSILON) n -= 1;
      lines.push(rest.slice(0, n).join(''));
      rest = rest.slice(n);
    }
    line = rest.join('');
  }
  if (line) lines.push(line);
  return lines;
}

export interface TextSpec {
  frame: Frame;
  role: TextRole;
  font: FontPair;
  style?: FontStyle;
  size: number;
  color: string;
  lineHeight: number;
  letterSpacing?: number;
  align?: 'left' | 'center';
  /** Space between paragraphs. */
  gap?: number;
  paragraphs: Array<{ text: string; bullet?: boolean; link?: string; runs?: TextRun[] }>;
}

/**
 * Runs joined with whitespace collapsed exactly as `normalizeText` collapses
 * it, as one look per character; adjacent characters in the same look merge.
 */
export function normalizeRuns(runs: readonly TextRun[]): { text: string; looks: RunLook[] } {
  const chars: string[] = [];
  const looks: RunLook[] = [];
  let pendingSpace: RunLook | null = null;
  for (const run of runs) {
    const { text, ...look } = run;
    for (const ch of Array.from(text)) {
      if (/\s/.test(ch)) { if (chars.length) pendingSpace = pendingSpace ?? look; continue; }
      if (pendingSpace) { chars.push(' '); looks.push(pendingSpace); pendingSpace = null; }
      chars.push(ch); looks.push(look);
    }
  }
  return { text: chars.join(''), looks };
}

const sameLook = (a: RunLook, b: RunLook): boolean =>
  a.emphasis === b.emphasis && a.bold === b.bold && a.color === b.color && a.to === b.to
  && a.highlight === b.highlight && a.underline === b.underline && a.outline === b.outline;

/** Cuts characters `[start, end)` into pieces of one look. */
function pieces(chars: string[], looks: RunLook[], start: number, end: number): TextRun[] {
  const out: TextRun[] = [];
  for (let i = start; i < end; i += 1) {
    const last = out[out.length - 1];
    if (last && sameLook(last, looks[i]!)) last.text += chars[i]!;
    else out.push({ ...looks[i]!, text: chars[i]! });
  }
  return out;
}

const clearLook = (r: TextRun): TextRun => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== false)) as unknown as TextRun;

/**
 * Sets paragraphs in a box. The first baseline centres the font's ascent plus
 * descent in the line pitch; every next line is one pitch lower.
 */
export function setText(m: Measurer, spec: TextSpec): TextElement {
  const style = spec.style ?? 'regular';
  const letterSpacing = spec.letterSpacing ?? 0;
  const align = spec.align ?? 'left';
  const family = spec.font.embedded;
  const { ascent, descent } = m.vertical(family, style, spec.size);
  const firstBaseline = (spec.lineHeight - (ascent + descent)) / 2 + ascent;
  const width = (s: string): number => m.width(family, style, s, spec.size, letterSpacing);
  let cursor = 0;
  const boldWidth = (s: string): number => m.width(family, 'bold', s, spec.size, letterSpacing);
  const paragraphs: TextParagraph[] = spec.paragraphs.map((p, i) => {
    const styled = p.runs?.length ? normalizeRuns(p.runs) : null;
    const text = styled ? styled.text : normalizeText(p.text);
    const chars = Array.from(text);
    const indent = p.bullet ? RULES.bulletIndent : 0;
    const spaceBefore = i > 0 ? spec.gap ?? 0 : 0;
    cursor += spaceBefore;
    // A bold run widens its words: wrap as if the whole paragraph were bold, so a line never runs past the box.
    const wrapWidth = styled && style !== 'bold' && styled.looks.some((l) => l.bold) ? boldWidth : width;
    let at = 0;
    const lines: TextLine[] = wrapLine(wrapWidth, text, spec.frame.w - indent).map((t) => {
      let segments: TextSegment[] | undefined;
      let w = width(t);
      if (styled) {
        const start = text.indexOf(t, at);
        const from = start < 0 ? at : start;
        const end = from + Array.from(t).length;
        at = end;
        let x = 0;
        segments = pieces(chars, styled.looks, from, end).map((piece) => {
          const sw = (piece.bold && style !== 'bold' ? boldWidth : width)(piece.text);
          const seg = { ...clearLook(piece), dx: r2(x), width: r2(sw) };
          x += sw;
          return seg;
        });
        w = x;
      }
      const dx = indent + (align === 'center' ? (spec.frame.w - indent - w) / 2 : 0);
      const line: TextLine = { text: t, dx: r2(dx), baseline: r2(cursor + firstBaseline), width: r2(w), ...(segments ? { segments } : {}) };
      cursor += spec.lineHeight;
      return line;
    });
    return {
      text,
      bullet: p.bullet ? { char: RULES.bulletChar, indent } : null,
      spaceBefore,
      lines,
      ...(p.link ? { link: p.link } : {}),
      ...(styled ? { runs: pieces(chars, styled.looks, 0, chars.length).map(clearLook) } : {}),
    };
  });
  return {
    kind: 'text',
    role: spec.role,
    x: r2(spec.frame.x), y: r2(spec.frame.y), w: r2(spec.frame.w), h: r2(spec.frame.h),
    font: spec.font,
    style,
    size: spec.size,
    color: spec.color,
    lineHeight: r2(spec.lineHeight),
    letterSpacing,
    align,
    paragraphs,
    usedHeight: r2(cursor),
  };
}

export function lineCount(t: TextElement): number {
  return t.paragraphs.reduce((n, p) => n + p.lines.length, 0);
}

export interface FitContext {
  m: Measurer;
  findings: LayoutFinding[];
  slideId: string;
}

/**
 * The title rule: try each step on one line; if none fits, wrap at the last
 * step. More than `titleMaxLines` lines, or taller than the region, is an
 * overflow finding; the text is kept whole, never cut.
 */
export function fitTitle(ctx: FitContext, base: Omit<TextSpec, 'size' | 'lineHeight' | 'paragraphs'>, text: string, steps: readonly number[]): TextElement {
  const style = base.style ?? 'bold';
  const clean = normalizeText(text);
  for (const size of steps) {
    if (ctx.m.width(base.font.embedded, style, clean, size) <= base.frame.w + EPSILON) {
      return setText(ctx.m, { ...base, style, size, lineHeight: size * RULES.titlePitch, paragraphs: [{ text: clean }] });
    }
  }
  const size = steps[steps.length - 1]!;
  const box = setText(ctx.m, { ...base, style, size, lineHeight: size * RULES.titlePitch, paragraphs: [{ text: clean }] });
  const lines = lineCount(box);
  const over = box.usedHeight - base.frame.h;
  if (lines > RULES.titleMaxLines || over > EPSILON) {
    ctx.findings.push({
      slideId: ctx.slideId, kind: 'overflow', region: base.role,
      detail: `${base.role} needs ${lines} lines at ${size}pt (at most ${RULES.titleMaxLines}), ${r2(box.usedHeight)}pt of a ${r2(base.frame.h)}pt region`,
      ...(over > EPSILON ? { byPoints: r2(over) } : {}),
    });
  } else {
    ctx.findings.push({ slideId: ctx.slideId, kind: 'title-wrapped', region: base.role, detail: `${base.role} wrapped to ${lines} lines at ${size}pt` });
  }
  return box;
}

/**
 * The body rule: text keeps its size and wraps; running past the region is an
 * overflow finding naming the first paragraph that crosses.
 */
export function fitBody(ctx: FitContext, region: string, spec: TextSpec, noun = 'bullet'): TextElement {
  const box = setText(ctx.m, spec);
  reportOverflow(ctx, region, box, noun);
  return box;
}

export function reportOverflow(ctx: FitContext, region: string, box: TextElement, noun = 'paragraph'): void {
  const over = box.usedHeight - box.h;
  if (over <= EPSILON) return;
  const first = box.paragraphs[0]?.lines[0]?.baseline ?? 0;
  const crossing = box.paragraphs.findIndex((p) => p.lines.some((l) => l.baseline - first + box.lineHeight > box.h + EPSILON));
  ctx.findings.push({
    slideId: ctx.slideId, kind: 'overflow', region,
    detail: `${region}: ${lineCount(box)} lines need ${r2(box.usedHeight)}pt of a ${r2(box.h)}pt region; ${noun} ${crossing + 1} is the first to cross`,
    byPoints: r2(over),
  });
}

/** A one-line label positioned by its baseline and anchor; used for chart text. */
export function label(m: Measurer, o: { text: string; x: number; baselineY: number; anchor: 'start' | 'middle' | 'end'; font: FontPair; size: number; color: string }): TextElement {
  const w = m.width(o.font.embedded, 'regular', o.text, o.size);
  const left = o.anchor === 'end' ? o.x - w : o.anchor === 'middle' ? o.x - w / 2 : o.x;
  return {
    kind: 'text', role: 'chart-label',
    x: r2(left), y: r2(o.baselineY - o.size), w: r2(w), h: r2(o.size * 1.2),
    font: o.font, style: 'regular', size: o.size, color: o.color, lineHeight: r2(o.size * 1.2), letterSpacing: 0, align: 'left',
    paragraphs: [{ text: o.text, bullet: null, spaceBefore: 0, lines: [{ text: o.text, dx: 0, baseline: o.size, width: r2(w) }] }],
    usedHeight: r2(o.size * 1.2),
  };
}
