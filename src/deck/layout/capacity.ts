// What fits on a slide, computed from the same geometry, rules and theme the
// layouts use. Advisory: a host tells a model the real capacity before it
// drafts, so drafts rarely trip the layout's overflow findings. The stored-deck
// caps in DeckSpec stay as they are (8 bullets of 200 characters validate, but
// do not fit); layoutDeck's findings remain the measured truth.

import type { SlideLayout } from '../DeckSpec';
import { NEW_LAYOUT_GEOMETRY as G } from './layouts';
import { Measurer, type FontMetrics } from './metrics';
import { CONTENT_WIDTH, GEOMETRY, RULES } from './rules';
import type { DeckThemeSpec } from './themes';

/** Ordinary English prose; its mean advance width per character stands in for "a character". */
export const CAPACITY_SAMPLE = 'The review found that onboarding time for new teams fell after the platform consolidated its build pipelines, while incident volume stayed flat.';

export interface RegionCapacity {
  /** The region name, as layout findings name it (`figure n label` covers every figure). */
  region: string;
  width: number;
  height: number;
  /** Point size and line pitch of the text set there. */
  size: number;
  lineHeight: number;
  /** Lines of continuous text the region holds. */
  lines: number;
  /** Characters of ordinary prose per line (an estimate from `CAPACITY_SAMPLE`). */
  charsPerLine: number;
  /** For a list: how many one-line items fit, counting the gap between items. */
  items?: number;
}

export interface SlideCapacity {
  layout: SlideLayout;
  regions: RegionCapacity[];
}

/**
 * What fits in each text region of a layout under `theme`, for the worst case
 * the layout allows (four figures, six timeline steps, a comparison with a
 * verdict, a chart with a caption). `fonts` must cover the theme's embedded family.
 */
export function slideCapacity(layout: SlideLayout, theme: DeckThemeSpec, fonts: FontMetrics): SlideCapacity {
  const m = new Measurer(fonts);
  const family = theme.font.embedded;
  const { body: bodyType, caption, display, title } = theme.typeScale;
  const perChar = (size: number, style: 'regular' | 'bold'): number => m.width(family, style, CAPACITY_SAMPLE, size) / CAPACITY_SAMPLE.length;
  const region = (name: string, w: number, h: number, size: number, pitch: number, o: { style?: 'regular' | 'bold'; indent?: number; gap?: number } = {}): RegionCapacity => {
    const lines = Math.max(0, Math.floor(h / pitch + 1e-9));
    const out: RegionCapacity = {
      region: name, width: round(w), height: round(h), size, lineHeight: round(pitch), lines,
      charsPerLine: Math.max(0, Math.floor((w - (o.indent ?? 0)) / perChar(size, o.style ?? 'regular'))),
    };
    if (o.gap !== undefined) out.items = Math.max(0, Math.floor((h + o.gap) / (pitch + o.gap) + 1e-9));
    return out;
  };
  const bulletPitch = bodyType.size * RULES.bulletPitch;
  const list = (name: string, w: number, h: number): RegionCapacity => region(name, w, h, bodyType.size, bulletPitch, { style: bodyType.weight, indent: RULES.bulletIndent, gap: RULES.bulletGap });
  const body = GEOMETRY.body;
  const half = (CONTENT_WIDTH - RULES.columnGap) / 2;

  const regions: RegionCapacity[] = [];
  switch (layout) {
    case 'title': case 'section':
      regions.push(list('standfirst', CONTENT_WIDTH, RULES.standfirstHeight));
      break;
    case 'bullets':
      regions.push(list('body', body.w, body.h));
      break;
    case 'two-column':
      regions.push(list('left column', half, body.h), list('right column', half, body.h));
      break;
    case 'chart':
      regions.push(list('chart caption', body.w, RULES.chartCaptionHeight - 8));
      break;
    case 'quote': {
      const inset = RULES.panelInset;
      regions.push(region('quote', body.w - 2 * inset, body.h - 1.4 * 72, RULES.quoteSize, RULES.quoteSize * RULES.quotePitch));
      break;
    }
    case 'image': {
      const inset = RULES.panelInset;
      regions.push(region('image caption', body.w - 2 * inset, body.h - 2 * inset, caption.size, caption.size * 1.5, { style: caption.weight }));
      break;
    }
    case 'key-figures': {
      const w = (body.w - G.figureGap * 3) / 4;
      const pitch = bodyType.size * G.labelPitch;
      regions.push(
        region('figure n value', w, display.size * 1.15, display.size, display.size * 1.15, { style: display.weight }),
        region('figure n label', w, pitch * G.figureLabelLines, bodyType.size, pitch, { style: bodyType.weight }),
        region('figure n delta', w, caption.size * 1.4, caption.size, caption.size * 1.4, { style: 'bold' }),
      );
      break;
    }
    case 'table': {
      const fs = RULES.tableFontSize;
      const rowH = fs * RULES.tablePitch + 2 * RULES.tablePadding;
      const cell = region('table', body.w / 5 - 2 * RULES.tablePadding, body.h, fs, fs * RULES.tablePitch);
      // Rows of one-line cells, header included.
      regions.push({ ...cell, lines: Math.floor(body.h / rowH + 1e-9), items: Math.floor(body.h / rowH + 1e-9) - 1 });
      break;
    }
    case 'comparison': {
      const verdictH = bulletPitch * G.verdictLines;
      const top = bodyType.size * G.comparisonHeadPitch + G.comparisonHeadGap;
      const h = body.h - verdictH - G.verdictGap - top;
      regions.push(
        region('left heading', half, bodyType.size * G.comparisonHeadPitch, bodyType.size, bodyType.size * G.comparisonHeadPitch, { style: 'bold' }),
        list('left points', half, h), list('right points', half, h),
        region('verdict', CONTENT_WIDTH, verdictH, bodyType.size, bulletPitch, { style: 'bold' }),
      );
      break;
    }
    case 'timeline': {
      const w = body.w / 6 - 16;
      const labelPitch = bodyType.size * 1.25;
      const lineY = body.y + 8 + caption.size * 1.3 + G.timelineGap;
      const labelTop = lineY + G.timelineDotRadius + G.timelineGap;
      regions.push(
        region('step n date', w, caption.size * 1.3, caption.size, caption.size * 1.3, { style: 'bold' }),
        region('step n label', w, labelPitch * G.timelineLabelLines, bodyType.size, labelPitch, { style: 'bold' }),
        // Under a label of the most lines it may take.
        region('step n detail', w, body.y + body.h - (labelTop + labelPitch * G.timelineLabelLines + 8), caption.size, caption.size * 1.35, { style: caption.weight }),
      );
      break;
    }
    case 'agenda':
      regions.push({ ...region('item n', body.w - G.agendaTextX, G.agendaRow - (G.agendaRow - bulletPitch) / 2, bodyType.size, bulletPitch, { style: 'bold' }), items: Math.min(6, Math.floor((body.h - 8) / G.agendaRow)) });
      break;
    case 'closing': {
      const linePitch = title.size * 1.2;
      const headY = body.y + linePitch * G.closingLineLines + G.closingGap;
      const contactY = body.y + body.h - caption.size * 1.4;
      const top = headY + caption.size * 1.4 + 6;
      regions.push(
        region('closing line', body.w, linePitch * G.closingLineLines, title.size, linePitch),
        list('next steps', body.w, contactY - 12 - top),
        region('contact', body.w, caption.size * 1.4, caption.size, caption.size * 1.4, { style: caption.weight }),
      );
      break;
    }
  }
  return { layout, regions };
}

const round = (v: number): number => Math.round(v * 100) / 100;
