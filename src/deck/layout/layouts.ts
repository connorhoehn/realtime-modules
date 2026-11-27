// The layouts, each written once: a function from a slide to elements in regions.

import type { DeckSlide, DeckSource, DeckSpec, SlideLayout } from '../DeckSpec';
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

const cover = (kind: TitleKind, withSubtitle: boolean): LayoutFn<DeckSlide> => (ctx, slide) => {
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

export const LAYOUTS: Record<SlideLayout, LayoutFn<DeckSlide>> = {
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
  let region: Frame = GEOMETRY.footer;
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
    frame: frame(region), role: 'footer', font: ctx.theme.font, size: RULES.footerSize, color: ctx.theme.muted,
    lineHeight: GEOMETRY.footer.h, paragraphs: [{ text }],
  });
  reportOverflow(ctx, 'footer', box, 'line');
  return box;
}
