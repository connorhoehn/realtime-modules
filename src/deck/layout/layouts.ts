// The layouts, each written once: a function from a slide to elements in regions.

import type { DeckSlide, DeckSource, DeckSpec, SlideLayout } from '../DeckSpec';
import { layoutChart, layoutTable } from './chart';
import type { Measurer } from './metrics';
import type { Frame, LayoutFinding, SceneElement, TableCell, TextElement } from './scene';
import { CONTENT_WIDTH, GEOMETRY, MARGIN, RULES, type LayoutTheme } from './rules';
import { fitBody, fitTitle, normalizeText, r2, reportOverflow, setText, type FitContext } from './text';

export interface LayoutOptions {
  /** A link target for a source on the Sources slide (no link when omitted or when it returns undefined). */
  sourceLink?: (source: DeckSource) => string | undefined;
}

export interface LayoutContext extends FitContext {
  m: Measurer;
  theme: LayoutTheme;
  spec: DeckSpec;
  options: LayoutOptions;
  findings: LayoutFinding[];
}

/** The generated closing slide, as a slide with its own layout name. */
export interface SourcesSlide {
  id: string;
  layout: 'sources';
  title: string;
  eyebrow: string;
  sources: DeckSource[];
}

export type LayoutFn<S> = (ctx: LayoutContext, slide: S) => SceneElement[];

const frame = (f: Frame): Frame => ({ x: r2(f.x), y: r2(f.y), w: r2(f.w), h: r2(f.h) });

function bulletSpec(ctx: LayoutContext, items: string[], f: Frame) {
  return {
    frame: f, role: 'body' as const, font: ctx.theme.font, size: RULES.bulletSize, color: ctx.theme.text,
    lineHeight: RULES.bulletSize * RULES.bulletPitch, gap: RULES.bulletGap,
    paragraphs: items.map((text) => ({ text, bullet: true })),
  };
}

/** Bullets in a region, or nothing when there are none. */
function bullets(ctx: LayoutContext, region: string, items: string[] | undefined, f: Frame): SceneElement[] {
  if (!items?.length) return [];
  return [fitBody(ctx, region, bulletSpec(ctx, items, f))];
}

/** Eyebrow, title and accent rule: the master's furniture. */
function furniture(ctx: LayoutContext, slide: { eyebrow?: string; title: string }, steps: readonly number[]): { title: TextElement; elements: SceneElement[] } {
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
  const title = fitTitle(ctx, { frame: frame(GEOMETRY.title), role: 'title', font: theme.font, color: theme.text }, slide.title, steps);
  elements.push(title);
  elements.push({ kind: 'rect', ...frame(GEOMETRY.accent), fill: theme.accent, stroke: null });
  return { title, elements };
}

/** Centres a set box vertically in its region (when it fits), keeping it inside the region. */
function centreIn(box: TextElement, region: Frame): TextElement {
  if (box.usedHeight >= region.h) return box;
  return { ...box, y: r2(region.y + (region.h - box.usedHeight) / 2), h: box.usedHeight };
}

const cover = (steps: readonly number[], withSubtitle: boolean): LayoutFn<DeckSlide> => (ctx, slide) => {
  const { elements } = furniture(ctx, slide, steps);
  let standfirstY = GEOMETRY.body.y;
  if (withSubtitle && ctx.spec.subtitle) {
    const top = GEOMETRY.title.y + GEOMETRY.title.h + 0.15 * 72;
    const sub = setText(ctx.m, {
      frame: { x: MARGIN, y: top, w: CONTENT_WIDTH, h: 2 * RULES.subtitleSize * 1.2 }, role: 'subtitle', font: ctx.theme.font,
      size: RULES.subtitleSize, color: ctx.theme.muted, lineHeight: RULES.subtitleSize * 1.2, paragraphs: [{ text: ctx.spec.subtitle }],
    });
    reportOverflow(ctx, 'subtitle', sub, 'line');
    elements.push(sub);
    standfirstY = Math.max(standfirstY, top + sub.h + 12);
  }
  elements.push(...bullets(ctx, 'standfirst', slide.bullets, { x: MARGIN, y: standfirstY, w: CONTENT_WIDTH, h: RULES.standfirstHeight }));
  return elements;
};

export const LAYOUTS: Record<SlideLayout, LayoutFn<DeckSlide>> = {
  title: cover(RULES.titleSteps.title, true),
  section: cover(RULES.titleSteps.section, false),

  bullets(ctx, slide) {
    const { elements } = furniture(ctx, slide, RULES.titleSteps.content);
    return [...elements, ...bullets(ctx, 'body', slide.bullets, frame(GEOMETRY.body))];
  },

  'two-column'(ctx, slide) {
    const { elements } = furniture(ctx, slide, RULES.titleSteps.content);
    const w = (CONTENT_WIDTH - RULES.columnGap) / 2;
    const [left, right] = slide.columns ?? [[], []];
    return [
      ...elements,
      ...bullets(ctx, 'left column', left, { ...GEOMETRY.body, w }),
      ...bullets(ctx, 'right column', right, { ...GEOMETRY.body, x: MARGIN + w + RULES.columnGap, w }),
    ];
  },

  chart(ctx, slide) {
    const { elements } = furniture(ctx, slide, RULES.titleSteps.content);
    const cap = slide.bullets?.length ? RULES.chartCaptionHeight : 0;
    const body = GEOMETRY.body;
    if (slide.chart) elements.push(layoutChart(ctx, ctx.theme, slide.chart, { ...body, h: body.h - cap }));
    if (cap) elements.push(...bullets(ctx, 'chart caption', slide.bullets, { ...body, y: body.y + body.h - cap + 8, h: cap - 8 }));
    return elements;
  },

  quote(ctx, slide) {
    const { elements } = furniture(ctx, slide, RULES.titleSteps.content);
    const body = GEOMETRY.body;
    const inset = RULES.panelInset;
    elements.push({ kind: 'rect', ...frame(body), fill: ctx.theme.panel, stroke: null });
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
    const { elements } = furniture(ctx, slide, RULES.titleSteps.content);
    const body = GEOMETRY.body;
    const inset = RULES.panelInset;
    elements.push({ kind: 'rect', ...frame(body), fill: ctx.theme.panel, stroke: { color: ctx.theme.muted, width: 1, dash: true } });
    if (slide.image) {
      elements.push({ kind: 'image', ...frame(body), assetId: null, alt: normalizeText(slide.image.alt), fit: 'contain' });
      const region = { x: body.x + inset, y: body.y + inset, w: body.w - 2 * inset, h: body.h - 2 * inset };
      const alt = setText(ctx.m, {
        frame: region, role: 'caption', font: ctx.theme.font, size: RULES.imageAltSize, color: ctx.theme.muted,
        lineHeight: RULES.imageAltSize * 1.5, align: 'center', paragraphs: [{ text: slide.image.alt }],
      });
      reportOverflow(ctx, 'image caption', alt, 'line');
      elements.push(centreIn(alt, region));
    }
    return elements;
  },
};

/** The Sources slide: the deck saying, on the record, what it stands on. */
export const layoutSources: LayoutFn<SourcesSlide> = (ctx, slide) => {
  const { elements } = furniture(ctx, slide, RULES.titleSteps.content);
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

/** The footer every slide carries. */
export function footer(ctx: LayoutContext, text: string): TextElement {
  const box = setText(ctx.m, {
    frame: frame(GEOMETRY.footer), role: 'footer', font: ctx.theme.font, size: RULES.footerSize, color: ctx.theme.muted,
    lineHeight: GEOMETRY.footer.h, paragraphs: [{ text }],
  });
  reportOverflow(ctx, 'footer', box, 'line');
  return box;
}
