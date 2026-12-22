// The layouts, each written once: a function from a slide to elements in regions.

import type { PlainSlide, DeckSource, DeckSpec, SlideLayout } from '../DeckSpec';
import { layoutChart, layoutTable } from './chart';
import type { Measurer } from './metrics';
import type { Frame, LayoutFinding, RectElement, SceneElement, TableCell, TextElement } from './scene';
import { CONTENT_WIDTH, GEOMETRY, MARGIN, RULES, type LayoutTheme } from './rules';
import { titleSteps, type DeckThemeSpec } from './themes';
import { footerText } from '../theme';
import { fitBody, fitTitle, normalizeText, r2, reportOverflow, setText, type FitContext } from './text';

export interface LayoutOptions {
  /** A link target for a source on the Sources slide (no link when omitted or when it returns undefined). */
  sourceLink?: (source: DeckSource) => string | undefined;
  /**
   * When the generated Sources pages are added. `always` (the default) ends every
   * deck on them. `unless-own` leaves them out when the deck has its own slide with
   * id `sources` whose body or speaker notes name, by title, every source the other
   * slides cite; page numbers then count only the deck's slides. When that slide
   * misses a source, the pages are added.
   */
  sourcesPages?: 'always' | 'unless-own';
  /** With `unless-own`: a source the deck's own Sources slide need not name (an example or placeholder, say). */
  optionalSource?: (source: DeckSource) => boolean;
}

export interface LayoutContext extends FitContext {
  m: Measurer;
  /** The palette, derived from `deckTheme` by `layoutThemeOf`. */
  theme: LayoutTheme;
  /** The whole theme: type scale, rule weight, corner radius, logo, footer. */
  deckTheme: DeckThemeSpec;
  spec: DeckSpec;
  options: LayoutOptions;
  findings: LayoutFinding[];
  /** Set by a layout that paints its own field: the scene background. */
  background?: string;
  /** Set by a layout whose footer sits on a fill: the footer text colour. */
  footerColor?: string;
  /** Set by a layout whose footer runs in one column: its x and width. */
  footerFrame?: { x: number; w: number };
}

/** The generated closing slide, as a slide with its own layout name. */
export interface SourcesSlide {
  id: string;
  layout: 'sources';
  title: string;
  eyebrow: string;
  sources: DeckSource[];
  /** Smaller type and tighter rows, so a list a few rows past one page still fits it. */
  dense?: boolean;
}

export type LayoutFn<S> = (ctx: LayoutContext, slide: S) => SceneElement[];

const frame = (f: Frame): Frame => ({ x: r2(f.x), y: r2(f.y), w: r2(f.w), h: r2(f.h) });

/** A panel or card: square unless the theme rounds its corners. */
export function panel(ctx: LayoutContext, f: Frame, fill: string | null, stroke: RectElement['stroke'] = null): RectElement {
  const r = ctx.deckTheme.cornerRadius;
  return { kind: 'rect', ...frame(f), fill, stroke, ...(r > 0 ? { radius: r } : {}) };
}

export type TitleKind = 'title' | 'section' | 'content';

function bulletSpec(ctx: LayoutContext, items: string[], f: Frame) {
  const body = ctx.deckTheme.typeScale.body;
  return {
    frame: f, role: 'body' as const, font: ctx.theme.font, style: body.weight, size: body.size, color: ctx.theme.text,
    lineHeight: body.size * RULES.bulletPitch, gap: RULES.bulletGap,
    paragraphs: items.map((text) => ({ text, bullet: true })),
  };
}

/** Bullets in a region, or nothing when there are none. */
function bullets(ctx: LayoutContext, region: string, items: string[] | undefined, f: Frame): SceneElement[] {
  if (!items?.length) return [];
  return [fitBody(ctx, region, bulletSpec(ctx, items, f))];
}

/** Eyebrow, title and accent rule: the master's furniture. */
export function furniture(ctx: LayoutContext, slide: { eyebrow?: string; title: string }, kind: TitleKind): { title: TextElement; elements: SceneElement[] } {
  const { theme } = ctx;
  const elements: SceneElement[] = [];
  if (slide.eyebrow) {
    const eyebrow = setText(ctx.m, {
      frame: frame(GEOMETRY.eyebrow), role: 'eyebrow', font: theme.font, style: 'bold', size: RULES.eyebrowSize,
      color: theme.accent, lineHeight: GEOMETRY.eyebrow.h, letterSpacing: RULES.eyebrowLetterSpacing,
      paragraphs: [{ text: slide.eyebrow.toUpperCase() }],
    });
    reportOverflow(ctx, 'eyebrow', eyebrow, 'line');
    elements.push(eyebrow);
  }
  const steps = titleSteps(ctx.deckTheme.typeScale)[kind];
  const style = (kind === 'title' ? ctx.deckTheme.typeScale.display : ctx.deckTheme.typeScale.title).weight;
  const title = fitTitle(ctx, { frame: frame(GEOMETRY.title), role: 'title', font: theme.font, style, color: theme.text }, slide.title, steps);
  elements.push(title);
  elements.push({ kind: 'rect', ...frame({ ...GEOMETRY.accent, h: ctx.deckTheme.ruleWeight }), fill: theme.accent, stroke: null });
  return { title, elements };
}

/** Centres a set box vertically in its region (when it fits), keeping it inside the region. */
function centreIn(box: TextElement, region: Frame): TextElement {
  if (box.usedHeight >= region.h) return box;
  return { ...box, y: r2(region.y + (region.h - box.usedHeight) / 2), h: box.usedHeight };
}

const cover = (kind: TitleKind, withSubtitle: boolean): LayoutFn<PlainSlide> => (ctx, slide) => {
  const { elements } = furniture(ctx, slide, kind);
  let standfirstY = GEOMETRY.body.y;
  if (withSubtitle && ctx.spec.subtitle) {
    const top = GEOMETRY.title.y + GEOMETRY.title.h + 0.15 * 72;
    const st = ctx.deckTheme.typeScale.subtitle;
    const sub = setText(ctx.m, {
      frame: { x: MARGIN, y: top, w: CONTENT_WIDTH, h: 2 * st.size * 1.2 }, role: 'subtitle', font: ctx.theme.font, style: st.weight,
      size: st.size, color: ctx.theme.muted, lineHeight: st.size * 1.2, paragraphs: [{ text: ctx.spec.subtitle }],
    });
    reportOverflow(ctx, 'subtitle', sub, 'line');
    elements.push(sub);
    standfirstY = Math.max(standfirstY, top + sub.h + 12);
  }
  elements.push(...bullets(ctx, 'standfirst', slide.bullets, { x: MARGIN, y: standfirstY, w: CONTENT_WIDTH, h: RULES.standfirstHeight }));
  return elements;
};

/** The 0.152 layouts (plain furniture, no style), kept for reference; `layoutDeck` uses `RICH_LAYOUTS`. */
export const PLAIN_LAYOUTS: Partial<Record<SlideLayout, LayoutFn<PlainSlide>>> = {
  'key-figures': (ctx, slide) => NEW_LAYOUTS['key-figures'](ctx, slide),
  table: (ctx, slide) => NEW_LAYOUTS.table(ctx, slide),
  comparison: (ctx, slide) => NEW_LAYOUTS.comparison(ctx, slide),
  timeline: (ctx, slide) => NEW_LAYOUTS.timeline(ctx, slide),
  agenda: (ctx, slide) => NEW_LAYOUTS.agenda(ctx, slide),
  closing: (ctx, slide) => NEW_LAYOUTS.closing(ctx, slide),
  title: cover('title', true),
  section: cover('section', false),

  bullets(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    return [...elements, ...bullets(ctx, 'body', slide.bullets, frame(GEOMETRY.body))];
  },

  'two-column'(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const w = (CONTENT_WIDTH - RULES.columnGap) / 2;
    const [left, right] = slide.columns ?? [[], []];
    return [
      ...elements,
      ...bullets(ctx, 'left column', left, { ...GEOMETRY.body, w }),
      ...bullets(ctx, 'right column', right, { ...GEOMETRY.body, x: MARGIN + w + RULES.columnGap, w }),
    ];
  },

  chart(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const cap = slide.bullets?.length ? RULES.chartCaptionHeight : 0;
    const body = GEOMETRY.body;
    if (slide.chart) elements.push(layoutChart(ctx, ctx.theme, slide.chart, { ...body, h: body.h - cap }));
    if (cap) elements.push(...bullets(ctx, 'chart caption', slide.bullets, { ...body, y: body.y + body.h - cap + 8, h: cap - 8 }));
    return elements;
  },

  quote(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const body = GEOMETRY.body;
    const inset = RULES.panelInset;
    elements.push(panel(ctx, body, ctx.theme.panel));
    if (slide.quote) {
      const region = { x: body.x + inset, y: body.y + inset, w: body.w - 2 * inset, h: body.h - 1.4 * 72 };
      const quote = setText(ctx.m, {
        frame: region, role: 'quote', font: ctx.theme.font, style: 'italic', size: RULES.quoteSize, color: ctx.theme.text,
        lineHeight: RULES.quoteSize * RULES.quotePitch, paragraphs: [{ text: `“${normalizeText(slide.quote.text)}”` }],
      });
      reportOverflow(ctx, 'quote', quote, 'line');
      elements.push(centreIn(quote, region));
      const by = setText(ctx.m, {
        frame: { x: region.x, y: body.y + body.h - 0.85 * 72, w: region.w, h: 0.4 * 72 }, role: 'attribution', font: ctx.theme.font,
        size: RULES.attributionSize, color: ctx.theme.muted, lineHeight: 0.4 * 72, paragraphs: [{ text: `— ${slide.quote.by}` }],
      });
      reportOverflow(ctx, 'attribution', by, 'line');
      elements.push(by);
    }
    return elements;
  },

  image(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const body = GEOMETRY.body;
    const inset = RULES.panelInset;
    elements.push(panel(ctx, body, ctx.theme.panel, { color: ctx.theme.muted, width: 1, dash: true }));
    if (slide.image) {
      elements.push({ kind: 'image', ...frame(body), assetId: null, alt: normalizeText(slide.image.alt), fit: 'contain' });
      const region = { x: body.x + inset, y: body.y + inset, w: body.w - 2 * inset, h: body.h - 2 * inset };
      const alt = setText(ctx.m, {
        frame: region, role: 'caption', font: ctx.theme.font, style: ctx.deckTheme.typeScale.caption.weight, size: ctx.deckTheme.typeScale.caption.size, color: ctx.theme.muted,
        lineHeight: ctx.deckTheme.typeScale.caption.size * 1.5, align: 'center', paragraphs: [{ text: slide.image.alt }],
      });
      reportOverflow(ctx, 'image caption', alt, 'line');
      elements.push(centreIn(alt, region));
    }
    return elements;
  },
};

/** Sets text and reports it when it runs past its box. */
function boxed(ctx: LayoutContext, region: string, spec: Parameters<typeof setText>[1], noun = 'line'): TextElement {
  const box = setText(ctx.m, spec);
  reportOverflow(ctx, region, box, noun);
  return box;
}

/** Inner geometry of the new layouts, in points, shared with `slideCapacity`. */
export const NEW_LAYOUT_GEOMETRY = {
  figureGap: 24,
  figureTop: 18,
  figureLabelLines: 3,
  labelPitch: 1.3,
  comparisonHeadPitch: 1.3,
  comparisonHeadGap: 14,
  verdictLines: 2,
  verdictGap: 20,
  timelineDotRadius: 7,
  timelineGap: 16,
  timelineLabelLines: 3,
  agendaRow: 52,
  agendaMarker: 15,
  agendaTextX: 48,
  closingLineLines: 2,
  closingGap: 24,
} as const;
const G = NEW_LAYOUT_GEOMETRY;

/** Column split for a table: each column's share follows its widest cell, at least 80 pt. */
function tableShares(ctx: LayoutContext, rows: string[][]): number[] {
  const fs = RULES.tableFontSize;
  const widths = rows[0]!.map((_h, j) => Math.max(80, ...rows.map((r, i) => ctx.m.width(ctx.theme.font.embedded, i === 0 ? 'bold' : 'regular', r[j] ?? '', fs) + 2 * RULES.tablePadding)));
  const total = widths.reduce((a, b) => a + b, 0);
  return widths.map((w) => w / total);
}

export const NEW_LAYOUTS: Record<'key-figures' | 'table' | 'comparison' | 'timeline' | 'agenda' | 'closing', LayoutFn<PlainSlide>> = {
  'key-figures'(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const figures = slide.figures ?? [];
    const body = GEOMETRY.body;
    const { display, body: bodyType, caption } = ctx.deckTheme.typeScale;
    const n = Math.max(1, figures.length);
    const w = (body.w - G.figureGap * (n - 1)) / n;
    const valueH = display.size * 1.15;
    const pitch = bodyType.size * G.labelPitch;
    // The block (rule, value, label, delta) sits centred in the body region.
    const blockH = G.figureTop + valueH + 8 + pitch * G.figureLabelLines + 8 + caption.size * 1.4;
    const top = body.y + Math.max(0, (body.h - blockH) / 2);
    figures.forEach((f, i) => {
      const x = body.x + i * (w + G.figureGap);
      let y = top + G.figureTop;
      // A hairline over each figure instead of a filled card: every text then sits on the background.
      const ruleY = r2(top);
      elements.push({ kind: 'line', x1: r2(x), y1: ruleY, x2: r2(x + w), y2: ruleY, color: ctx.theme.grid, width: 1.5 });
      elements.push(boxed(ctx, `figure ${i + 1} value`, {
        frame: { x, y, w, h: valueH }, role: 'title', font: ctx.theme.font, style: display.weight, size: display.size,
        color: ctx.theme.accent, lineHeight: valueH, paragraphs: [{ text: f.value }],
      }));
      y += valueH + 8;
      elements.push(boxed(ctx, `figure ${i + 1} label`, {
        frame: { x, y, w, h: pitch * G.figureLabelLines }, role: 'body', font: ctx.theme.font, style: bodyType.weight, size: bodyType.size,
        color: ctx.theme.text, lineHeight: pitch, paragraphs: [{ text: f.label }],
      }));
      y += pitch * G.figureLabelLines + 8;
      if (f.delta) {
        elements.push(boxed(ctx, `figure ${i + 1} delta`, {
          frame: { x, y, w, h: caption.size * 1.4 }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
          color: ctx.theme.muted, lineHeight: caption.size * 1.4, paragraphs: [{ text: f.delta }],
        }));
      }
    });
    return elements;
  },

  table(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    if (!slide.table) return elements;
    const { theme } = ctx;
    const grid = [slide.table.header, ...slide.table.rows];
    const rows: TableCell[][] = grid.map((r, i) => r.map((text) => ({ text, style: i === 0 ? 'bold' as const : 'regular' as const, color: theme.text })));
    elements.push(layoutTable(ctx, theme, rows, tableShares(ctx, grid), frame(GEOMETRY.body), theme.panel));
    return elements;
  },

  comparison(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const c = slide.comparison;
    if (!c) return elements;
    const body = GEOMETRY.body;
    const { body: bodyType } = ctx.deckTheme.typeScale;
    const verdictH = c.verdict ? bodyType.size * RULES.bulletPitch * G.verdictLines : 0;
    const bottom = body.y + body.h - (c.verdict ? verdictH + G.verdictGap : 0);
    const w = (CONTENT_WIDTH - RULES.columnGap) / 2;
    const headH = bodyType.size * G.comparisonHeadPitch;
    ([[c.left, 'left'], [c.right, 'right']] as const).forEach(([side, name], i) => {
      const x = MARGIN + i * (w + RULES.columnGap);
      elements.push(boxed(ctx, `${name} heading`, {
        frame: { x, y: body.y, w, h: headH }, role: 'subtitle', font: ctx.theme.font, style: 'bold', size: bodyType.size,
        color: ctx.theme.text, lineHeight: headH, paragraphs: [{ text: side.title }],
      }));
      const ruleY = r2(body.y + headH + 4);
      elements.push({ kind: 'line', x1: r2(x), y1: ruleY, x2: r2(x + w), y2: ruleY, color: ctx.theme.accent, width: 1.5 });
      const top = body.y + headH + G.comparisonHeadGap;
      elements.push(...bullets(ctx, `${name} points`, side.points, { x, y: top, w, h: bottom - top }));
    });
    if (c.verdict) {
      const y = body.y + body.h - verdictH;
      elements.push({ kind: 'line', x1: r2(MARGIN), y1: r2(y - G.verdictGap / 2), x2: r2(MARGIN + CONTENT_WIDTH), y2: r2(y - G.verdictGap / 2), color: ctx.theme.grid, width: 1 });
      elements.push(boxed(ctx, 'verdict', {
        frame: { x: MARGIN, y, w: CONTENT_WIDTH, h: verdictH }, role: 'body', font: ctx.theme.font, style: 'bold', size: bodyType.size,
        color: ctx.theme.text, lineHeight: bodyType.size * RULES.bulletPitch, paragraphs: [{ text: c.verdict }],
      }));
    }
    return elements;
  },

  timeline(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const steps = slide.timeline ?? [];
    if (!steps.length) return elements;
    const body = GEOMETRY.body;
    const { body: bodyType, caption } = ctx.deckTheme.typeScale;
    const slot = body.w / steps.length;
    const dateH = caption.size * 1.3;
    const lineY = body.y + 8 + dateH + G.timelineGap;
    const xs = steps.map((_s, i) => body.x + slot * (i + 0.5));
    elements.push({ kind: 'line', x1: r2(xs[0]!), y1: r2(lineY), x2: r2(xs.at(-1)!), y2: r2(lineY), color: ctx.theme.grid, width: 2 });
    const labelPitch = bodyType.size * 1.25;
    const labelTop = lineY + G.timelineDotRadius + G.timelineGap;
    const labels = steps.map((s, i) => boxed(ctx, `step ${i + 1} label`, {
      frame: { x: body.x + slot * i + 8, y: labelTop, w: slot - 16, h: labelPitch * G.timelineLabelLines }, role: 'body', font: ctx.theme.font, style: 'bold', size: bodyType.size,
      color: ctx.theme.text, lineHeight: labelPitch, align: 'center', paragraphs: [{ text: s.label }],
    }));
    // Details start under the tallest label (within its box), so they line up across steps.
    const detailTop = labelTop + Math.min(Math.max(...labels.map((l) => l.usedHeight)), labelPitch * G.timelineLabelLines) + 8;
    steps.forEach((s, i) => {
      const x = body.x + slot * i + 8;
      const w = slot - 16;
      elements.push({ kind: 'circle', cx: r2(xs[i]!), cy: r2(lineY), r: G.timelineDotRadius, fill: ctx.theme.accent });
      elements.push(boxed(ctx, `step ${i + 1} date`, {
        frame: { x, y: body.y + 8, w, h: dateH }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
        color: ctx.theme.accent, lineHeight: dateH, align: 'center', paragraphs: [{ text: s.date }],
      }));
      elements.push({ ...labels[i]!, h: r2(detailTop - 8 - labelTop) });
      if (s.detail) {
        elements.push(boxed(ctx, `step ${i + 1} detail`, {
          frame: { x, y: detailTop, w, h: body.y + body.h - detailTop }, role: 'caption', font: ctx.theme.font, style: caption.weight, size: caption.size,
          color: ctx.theme.muted, lineHeight: caption.size * 1.35, align: 'center', paragraphs: [{ text: s.detail }],
        }));
      }
    });
    return elements;
  },

  agenda(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const a = slide.agenda;
    if (!a) return elements;
    const body = GEOMETRY.body;
    const { body: bodyType, caption } = ctx.deckTheme.typeScale;
    const pitch = bodyType.size * RULES.bulletPitch;
    const r = G.agendaMarker;
    a.items.forEach((item, i) => {
      const rowY = body.y + 8 + i * G.agendaRow;
      const cy = rowY + G.agendaRow / 2;
      const current = a.current === i;
      elements.push({ kind: 'circle', cx: r2(body.x + r), cy: r2(cy), r, fill: current ? ctx.theme.accent : ctx.theme.panel });
      elements.push(boxed(ctx, `item ${i + 1} number`, {
        frame: { x: body.x, y: cy - r, w: 2 * r, h: 2 * r }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
        color: current ? ctx.deckTheme.colors.accentInk : ctx.theme.text, lineHeight: 2 * r, align: 'center', paragraphs: [{ text: String(i + 1) }],
      }));
      const top = cy - pitch / 2;
      elements.push(boxed(ctx, `item ${i + 1}`, {
        frame: { x: body.x + G.agendaTextX, y: top, w: body.w - G.agendaTextX, h: rowY + G.agendaRow - top }, role: 'body', font: ctx.theme.font,
        style: current ? 'bold' : bodyType.weight, size: bodyType.size, color: ctx.theme.text, lineHeight: pitch, paragraphs: [{ text: item }],
      }));
    });
    return elements;
  },

  closing(ctx, slide) {
    const { elements } = furniture(ctx, slide, 'content');
    const c = slide.closing;
    if (!c) return elements;
    const body = GEOMETRY.body;
    const { title, caption } = ctx.deckTheme.typeScale;
    const linePitch = title.size * 1.2;
    const line = boxed(ctx, 'closing line', {
      frame: { x: body.x, y: body.y, w: body.w, h: linePitch * G.closingLineLines }, role: 'subtitle', font: ctx.theme.font, style: 'regular',
      size: title.size, color: ctx.theme.text, lineHeight: linePitch, paragraphs: [{ text: c.line }],
    });
    elements.push(line);
    const contactH = caption.size * 1.4;
    const contactY = body.y + body.h - contactH;
    if (c.nextSteps?.length) {
      const headY = body.y + linePitch * G.closingLineLines + G.closingGap;
      const headH = caption.size * 1.4;
      elements.push(boxed(ctx, 'next steps heading', {
        frame: { x: body.x, y: headY, w: body.w, h: headH }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
        color: ctx.theme.accent, lineHeight: headH, paragraphs: [{ text: 'Next steps' }],
      }));
      const top = headY + headH + 6;
      elements.push(...bullets(ctx, 'next steps', c.nextSteps, { x: body.x, y: top, w: body.w, h: (c.contact ? contactY - 12 : body.y + body.h) - top }));
    }
    if (c.contact) {
      elements.push(boxed(ctx, 'contact', {
        frame: { x: body.x, y: contactY, w: body.w, h: contactH }, role: 'caption', font: ctx.theme.font, style: caption.weight, size: caption.size,
        color: ctx.theme.muted, lineHeight: contactH, paragraphs: [{ text: c.contact }],
      }));
    }
    return elements;
  },
};

/** The Sources slide: the deck saying, on the record, what it stands on. */
export const layoutSources: LayoutFn<SourcesSlide> = (ctx, slide) => {
  const { elements } = furniture(ctx, slide, 'content');
  const { theme } = ctx;
  const rows: TableCell[][] = [
    [{ text: 'Source', style: 'bold', color: theme.text }, { text: 'Document', style: 'bold', color: theme.text }],
    ...slide.sources.map((s): TableCell[] => {
      const link = ctx.options.sourceLink?.(s);
      return [
        { text: normalizeText(s.title), style: 'regular', color: theme.text },
        { text: normalizeText(`${s.documentId}${s.anchor ? `#${s.anchor}` : ''}`), style: 'regular', color: theme.accent, ...(link ? { link } : {}) },
      ];
    }),
  ];
  elements.push(layoutTable(ctx, theme, rows, [0.62, 0.38], frame(GEOMETRY.body), theme.panel));
  return elements;
};

/** The logo frame for a placement: a small box above the eyebrow, or at one end of the footer row. */
export const LOGO_SIZE = { w: 88, h: GEOMETRY.footer.h } as const;
export function logoFrame(placement: NonNullable<DeckThemeSpec['logo']>['placement']): Frame {
  const top = (GEOMETRY.eyebrow.y - LOGO_SIZE.h) / 2;
  const left = MARGIN;
  const right = MARGIN + CONTENT_WIDTH - LOGO_SIZE.w;
  switch (placement) {
    case 'top-left': return frame({ x: left, y: top, ...LOGO_SIZE });
    case 'top-right': return frame({ x: right, y: top, ...LOGO_SIZE });
    case 'footer-left': return frame({ x: left, y: GEOMETRY.footer.y, ...LOGO_SIZE });
    case 'footer-right': return frame({ x: right, y: GEOMETRY.footer.y, ...LOGO_SIZE });
  }
}

/** The footer text a theme asks for: title, page numbers, both or neither (undefined). */
export function footerLine(theme: DeckThemeSpec, deckTitle: string, position: number, total: number): string | undefined {
  const { deckTitle: withTitle, pageNumbers } = theme.footer;
  if (withTitle && pageNumbers) return footerText(deckTitle, position, total);
  if (withTitle) return deckTitle;
  if (pageNumbers) return `${position} / ${total}`;
  return undefined;
}

/** The logo (when the theme has one) and the footer, which is always last when present. */
export function footerElements(ctx: LayoutContext, text: string | undefined): SceneElement[] {
  const out: SceneElement[] = [];
  const logo = ctx.deckTheme.logo;
  let region: Frame = ctx.footerFrame ? { ...GEOMETRY.footer, ...ctx.footerFrame } : GEOMETRY.footer;
  if (logo) {
    const f = logoFrame(logo.placement);
    out.push({ kind: 'image', ...f, assetId: logo.assetId, alt: `${ctx.deckTheme.name} logo`, fit: 'contain' });
    const gap = 12;
    if (logo.placement === 'footer-left') region = { ...region, x: region.x + LOGO_SIZE.w + gap, w: region.w - LOGO_SIZE.w - gap };
    if (logo.placement === 'footer-right') region = { ...region, w: region.w - LOGO_SIZE.w - gap };
  }
  if (text !== undefined) out.push(footer(ctx, text, region));
  return out;
}

/** The footer every slide carries. */
export function footer(ctx: LayoutContext, text: string, region: Frame = GEOMETRY.footer): TextElement {
  const box = setText(ctx.m, {
    frame: frame(region), role: 'footer', font: ctx.theme.font, size: RULES.footerSize, color: ctx.footerColor ?? ctx.theme.muted,
    lineHeight: GEOMETRY.footer.h, paragraphs: [{ text }],
  });
  reportOverflow(ctx, 'footer', box, 'line');
  return box;
}
