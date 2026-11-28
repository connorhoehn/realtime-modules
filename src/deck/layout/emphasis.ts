// Rich text runs: after a slide is laid out, the paragraphs that carry a title
// or bullet written as runs are set again with their pieces styled. Colours are
// resolved here, against the fill each text actually sits on, so a painter
// never decides contrast.

import type { DeckEmphasis, DeckRun } from '../DeckSpec';
import { mixHex } from './rules';
import { contrastRatio, relativeLuminance, type DeckThemeSpec } from './themes';
import type { Measurer } from './metrics';
import type { LayoutFinding, RunLook, SceneElement, TextElement, TextRun } from './scene';
import { normalizeText, r2, setText } from './text';

/** Roles that never carry a title or bullet. */
const SKIP_ROLES = new Set(['footer', 'chart-label', 'table-cell']);
/** The spec fields that may be written as runs. */
const RUN_FIELD = /^(title|bullets\[\d+\])$/;

const inside = (x: number, y: number, e: { x: number; y: number; w: number; h: number }): boolean =>
  x >= e.x && x <= e.x + e.w && y >= e.y && y <= e.y + e.h;

/**
 * The colours under a text element: the topmost filled rect, ellipse or path
 * drawn before it that holds the text's centre (both stops of a gradient), else
 * the slide background.
 */
export function fillsUnder(elements: readonly SceneElement[], index: number, background: string): string[] {
  const t = elements[index] as TextElement;
  const cx = t.x + Math.min(t.w, 40) / 2;
  const cy = t.y + Math.min(t.h, t.usedHeight || t.h) / 2;
  for (let i = index - 1; i >= 0; i -= 1) {
    const e = elements[i]!;
    if ((e.kind === 'rect' || e.kind === 'ellipse' || e.kind === 'path') && e.fill && !(e.kind === 'path' && e.icon)) {
      if ('opacity' in e && e.opacity !== undefined && e.opacity < 0.6) continue;
      if (!inside(cx, cy, e)) continue;
      return e.kind === 'rect' && e.gradient ? [e.fill, e.gradient.to] : [e.fill];
    }
    if (e.kind === 'image' && inside(cx, cy, e)) return ['#000000', '#FFFFFF'].map((c) => mixHex(c, background, 0.5));
  }
  return [background];
}

const worst = (fg: string, fills: readonly string[]): number => Math.min(...fills.map((f) => contrastRatio(fg, f)));

/** The look of one emphasis on text of colour `ink` over `fills`; a colour that fails contrast falls back to bold ink. */
export function resolveLook(emphasis: DeckEmphasis | undefined, ink: string, fills: readonly string[], theme: DeckThemeSpec, large: boolean): RunLook {
  if (!emphasis) return {};
  const need = large ? 3 : 4.5;
  const accent = theme.colors.accent;
  const fallback: RunLook = { emphasis, bold: true };
  switch (emphasis) {
    case 'bold': return { emphasis, bold: true };
    case 'underline': return { emphasis, underline: true };
    case 'outline': return large ? { emphasis, outline: true, color: ink } : fallback;
    case 'accent': {
      if (worst(accent, fills) >= need) return { emphasis, color: accent };
      const series = theme.colors.series.find((c) => worst(c, fills) >= need);
      return series ? { emphasis, color: series } : fallback;
    }
    case 'gradient': {
      const darkInk = relativeLuminance(ink) < 0.4;
      const candidates = [accent, ...theme.colors.series];
      const from = candidates.find((c) => worst(c, fills) >= need);
      if (!from) return fallback;
      const to = [...theme.colors.series.slice(1), mixHex(from, darkInk ? '#000000' : '#FFFFFF', 0.35)]
        .find((c) => c !== from && worst(c, fills) >= need);
      return to ? { emphasis, color: from, to } : { emphasis, color: from };
    }
    case 'highlight': {
      const darkInk = relativeLuminance(ink) < 0.4;
      const band = mixHex(accent, darkInk ? '#FFFFFF' : '#000000', darkInk ? 0.75 : 0.6);
      return contrastRatio(ink, band) >= need ? { emphasis, highlight: band } : fallback;
    }
    default: return {};
  }
}

/** Runs keyed by the plain text a reader sees (what the layouts were given). */
export type RunsByText = Map<string, DeckRun[]>;

export function collectRuns(texts: ReadonlyArray<string | DeckRun[] | undefined>, into: RunsByText = new Map()): RunsByText {
  for (const t of texts) {
    if (!Array.isArray(t)) continue;
    into.set(normalizeText(t.map((r) => r.text).join('')), t);
  }
  return into;
}

/**
 * Sets every paragraph whose text was written as runs again, with each run
 * styled. A paragraph that grows past its box adds an overflow finding.
 */
export function applyRuns(o: {
  m: Measurer; elements: SceneElement[]; background: string; theme: DeckThemeSpec; runs: RunsByText;
  findings: LayoutFinding[]; slideId: string;
}): void {
  if (!o.runs.size) return;
  o.elements.forEach((e, index) => {
    if (e.kind !== 'text' || SKIP_ROLES.has(e.role)) return;
    // Runs belong to the fields written as runs (a title, a bullet): text that only repeats one
    // (an agenda entry naming a slide's title) stays plain.
    const runsOf = (p: TextElement['paragraphs'][number]): DeckRun[] | undefined => (RUN_FIELD.test((p.bind ?? e.bind)?.path ?? '') ? o.runs.get(p.text) : undefined);
    if (!e.paragraphs.some((p) => runsOf(p))) return;
    const fills = fillsUnder(o.elements, index, o.background);
    const large = e.size >= 24 || (e.style === 'bold' && e.size >= 18.66);
    const set = setText(o.m, {
      frame: { x: e.x, y: e.y, w: e.w, h: e.h },
      role: e.role, font: e.font, style: e.style, size: e.size, color: e.color,
      lineHeight: e.lineHeight, letterSpacing: e.letterSpacing, align: e.align,
      gap: e.paragraphs[1]?.spaceBefore ?? 0,
      paragraphs: e.paragraphs.map((p) => {
        const runs = runsOf(p);
        const styled: TextRun[] | undefined = runs?.map((r) => ({ text: r.text, ...resolveLook(r.emphasis, e.color, fills, o.theme, large) }));
        return { text: p.text, ...(p.bullet ? { bullet: true } : {}), ...(p.link ? { link: p.link } : {}), ...(styled ? { runs: styled } : {}) };
      }),
    });
    // Keep the first baseline where the layout put it (titles are vertically placed by their measured block).
    const shift = (e.paragraphs[0]?.lines[0]?.baseline ?? 0) - (set.paragraphs[0]?.lines[0]?.baseline ?? 0);
    if (shift) for (const p of set.paragraphs) for (const l of p.lines) l.baseline = r2(l.baseline + shift);
    const grown = set.usedHeight - e.usedHeight;
    if (grown > 0.01 && set.usedHeight > e.h + 0.01) {
      o.findings.push({ slideId: o.slideId, kind: 'overflow', region: e.role, detail: `${e.role}: emphasis made the text ${r2(set.usedHeight)}pt in a ${r2(e.h)}pt region`, byPoints: r2(set.usedHeight - e.h) });
    }
    // Bindings ride through the re-set: the element's and each paragraph's.
    set.paragraphs.forEach((p, i) => { const b = e.paragraphs[i]?.bind; if (b) p.bind = b; });
    o.elements[index] = { ...set, ...(e.shadow ? { shadow: e.shadow } : {}), ...(e.bind ? { bind: e.bind } : {}) };
  });
}
