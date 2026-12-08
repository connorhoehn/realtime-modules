// What fits on a slide, computed from the same grid, rules and theme the
// designed layouts (rich.ts) use. Advisory: a host tells a model the real
// capacity before it drafts, so drafts rarely trip the layout's overflow
// findings. The stored-deck caps in DeckSpec stay as they are; layoutDeck's
// findings remain the measured truth.
//
// Every number is at the region's base type size. The layouts grow short
// content above that size to fill the slide, and never set it smaller, so the
// base size is the one that bounds capacity.

import type { SlideLayout } from '../DeckSpec';
import { Measurer, type FontMetrics } from './metrics';
import { BULLET_ROWS, RICH_LAYOUT_GEOMETRY as RG, bulletChip, bulletRowBase, bulletTextWidth, fieldTextFrame, richBodyFrame } from './rich';
import { RULES } from './rules';
import { STAGE_WIDTH } from './scene';
import { DEFAULT_GRID, styleComposition, type DeckThemeSpec } from './themes';

/** Ordinary English prose; its mean advance width per character stands in for "a character". */
export const CAPACITY_SAMPLE = 'The review found that onboarding time for new teams fell after the platform consolidated its build pipelines, while incident volume stayed flat.';

export interface RegionCapacity {
  /** The region name, as layout findings name it (`n` stands for any item's number). */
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
  /** For a list or a row of cards: how many one-line items fit. */
  items?: number;
}

export interface SlideCapacity {
  layout: SlideLayout;
  regions: RegionCapacity[];
}

/**
 * What fits in each text region of a layout under `theme`, for the worst case
 * the layout allows (four figures, six timeline steps, a comparison with a
 * verdict, a chart with a takeaway). `fonts` must cover the theme's embedded family.
 */
export function slideCapacity(layout: SlideLayout, theme: DeckThemeSpec, fonts: FontMetrics): SlideCapacity {
  const m = new Measurer(fonts);
  const family = theme.font.embedded;
  const ts = theme.typeScale;
  const style = styleComposition(theme.style);
  const gutter = theme.grid?.gutter ?? DEFAULT_GRID.gutter;
  const margin = theme.grid?.margin ?? DEFAULT_GRID.margin;
  const minimal = style === 'minimal';
  const pad = minimal ? 0 : RG.cardPad;
  const B = richBodyFrame(theme);
  const perChar = (size: number, weight: 'regular' | 'bold'): number => m.width(family, weight, CAPACITY_SAMPLE, size) / CAPACITY_SAMPLE.length;
  const region = (name: string, w: number, h: number, size: number, pitch: number, o: { weight?: 'regular' | 'bold'; indent?: number; gap?: number } = {}): RegionCapacity => {
    const lines = Math.max(0, Math.floor(h / pitch + 1e-9));
    const out: RegionCapacity = {
      region: name, width: round(w), height: round(h), size, lineHeight: round(pitch), lines,
      charsPerLine: Math.max(0, Math.floor((w - (o.indent ?? 0)) / perChar(size, o.weight ?? 'regular'))),
    };
    if (o.gap !== undefined) out.items = Math.max(0, Math.floor((h + o.gap) / (pitch + o.gap) + 1e-9));
    return out;
  };
  /** A bullet list as `bulletRows` sets it: body size plus `bump`, the bullet pitch and gap. */
  const list = (name: string, w: number, h: number, bump = 0, size = ts.body.size + bump): RegionCapacity =>
    region(name, w, h, size, size * RG.bulletPitch, { indent: RULES.bulletIndent, gap: RG.bulletGap });
  const col = (n: number, w = B.w): number => (w - gutter * (n - 1)) / n;
  const field = fieldTextFrame(style, margin);

  const regions: RegionCapacity[] = [];
  switch (layout) {
    case 'title': {
      // Under an eyebrow, a two-line display title and a two-line subtitle.
      const top = 96 + Math.max(ts.display.size, 52) * 1.1 * 2 + 18 + (ts.subtitle.size + 2) * 1.3 * 2 + 16 + 18;
      regions.push(region('standfirst', field.w, field.y + field.h - (field.y + top - 96), ts.body.size, ts.body.size * 1.35, { gap: 6 }));
      break;
    }
    case 'section': {
      const top = 196 + ts.display.size * 1.1 * 2 + 20;
      regions.push(region('standfirst', field.w, field.y + field.h - top, ts.subtitle.size, ts.subtitle.size * 1.35, { gap: 6 }));
      break;
    }
    case 'bullets': {
      // One row per item at the base size: a one-line row is the taller of a line and the marker chip, plus padding.
      const size = bulletRowBase(theme);
      const line = size * BULLET_ROWS.pitch;
      const row = Math.max(line, bulletChip(size)) + 2 * BULLET_ROWS.vpad;
      const items = Math.max(0, Math.floor((B.h + BULLET_ROWS.gap) / (row + BULLET_ROWS.gap) + 1e-9));
      regions.push({ ...region('bullet n', bulletTextWidth(B.w, size), row - 2 * BULLET_ROWS.vpad, size, line), items });
      break;
    }
    case 'two-column': {
      const w = col(2) - 2 * pad;
      const h = B.h - 2 * RG.cardPad - 6;
      regions.push(list('left column', w, h, 3), list('right column', w, h, 3));
      break;
    }
    case 'chart': {
      const w = Math.round(B.w * 0.32) - 2 * pad;
      const lead = 22;
      regions.push(region('chart caption', w, lead * 1.25 * 4, lead, lead * 1.25, { weight: 'bold' }));
      break;
    }
    case 'quote':
      regions.push(region('quote', B.w - 128, B.h - 32 - 70, 26, 26 * 1.3));
      break;
    case 'big-quote':
      regions.push(region('quote', STAGE_WIDTH - 2 * margin - (style === 'bold' ? 120 : 60), 250, 34, 34 * 1.25));
      break;
    case 'image':
      regions.push(region('image caption', B.w, 20, ts.caption.size, 20));
      break;
    case 'image-text': {
      const tw = STAGE_WIDTH - Math.round(STAGE_WIDTH * 0.44) - 2 * margin;
      const top = RG.titleTop + 30 + 2 * ts.title.size * RULES.titlePitch + RG.titleGap + 6;
      regions.push(list('body', tw, RG.bodyBottom - top));
      break;
    }
    case 'image-full':
      regions.push(region('standfirst', STAGE_WIDTH * 0.78, 60, ts.body.size, ts.body.size * 1.35));
      break;
    case 'key-figures': {
      const w = col(4) - 2 * pad;
      regions.push(
        region('figure n label', w, ts.body.size * RG.labelPitch * 2, ts.body.size + 1, (ts.body.size + 1) * RG.labelPitch, { weight: 'bold' }),
        region('figure n context', w, ts.caption.size * 1.35 * 2, ts.caption.size, ts.caption.size * 1.35),
      );
      break;
    }
    case 'big-number': {
      const rw = B.w - Math.round(B.w * 0.48) - gutter - 12;
      regions.push(list('story', rw, B.h - 8 - 44 - 30));
      break;
    }
    case 'kpi': {
      const w = col(4) - 2 * 16;
      regions.push(region('figure n label', w, 18, 11, 18, { weight: 'bold' }), region('figure n context', w, 20, ts.caption.size, 20));
      break;
    }
    case 'table': {
      const fs = 15;
      const rowH = fs * RULES.tablePitch + 2 * 8;
      const rows = Math.floor(B.h / rowH + 1e-9);
      regions.push({ ...region('table', B.w / 5 - 16, B.h, fs, fs * RULES.tablePitch), lines: rows, items: rows - 1 });
      break;
    }
    case 'comparison': {
      const w = col(2) - 2 * pad;
      const top = RG.cardPad + 40 + 18;
      const h = B.h - 56 - 16 - top - RG.cardPad;
      regions.push(
        region('left heading', w - 54, 40, ts.subtitle.size + 2, (ts.subtitle.size + 2) * 1.15, { weight: 'bold' }),
        list('left points', w, h, 2), list('right points', w, h, 2),
        region('verdict', B.w - 44, 56 - 12, ts.body.size + 1, (ts.body.size + 1) * 1.3, { weight: 'bold' }),
      );
      break;
    }
    case 'timeline': {
      // Six steps; type steps down to 80% before a word would break, so that is the floor.
      const w = B.w / 6 - gutter - 2 * (minimal ? 0 : 16);
      const cardH = B.h - 82 - 32;
      const label = Math.round(ts.body.size * 0.8);
      const detail = Math.round(ts.caption.size * 0.8);
      regions.push(
        region('step n date', B.w / 6 - 8, 24, 14, 24, { weight: 'bold' }),
        region('step n label', w, cardH, label, label * 1.25, { weight: 'bold' }),
        region('step n detail', w, cardH - label * 1.25 * 2 - 8, detail, detail * 1.35),
      );
      break;
    }
    case 'process':
    case 'cards': {
      const n = 4;
      const w = (layout === 'process' ? B.w / n - 12 - 2 * (minimal ? 0 : 16) : col(n) - 2 * pad);
      const h = layout === 'process' ? B.h - 64 - 16 - 18 - 12 : B.h - 2 * RG.cardPad - RG.badge - 26;
      const titleSize = ts.subtitle.size + 3;
      regions.push(
        region(`${layout === 'process' ? 'step' : 'card'} n title`, w, titleSize * 1.2 * 2, titleSize, titleSize * 1.2, { weight: 'bold' }),
        region(`${layout === 'process' ? 'step' : 'card'} n text`, w, h - titleSize * 1.2 * 2 - 10, ts.body.size, ts.body.size * 1.45),
      );
      break;
    }
    case 'matrix': {
      const qw = (B.w - 96 - 12) / 2 - 2 * (minimal ? 12 : 18);
      const qh = (B.h - 26 - 12) / 2;
      regions.push(
        region('quadrant n title', qw - 46, 34, ts.subtitle.size, ts.subtitle.size * 1.15, { weight: 'bold' }),
        region('quadrant n text', qw, qh - 16 - 44 - 10, ts.caption.size + 1, (ts.caption.size + 1) * 1.35),
      );
      break;
    }
    case 'people': {
      const w = col(4) - 2 * (minimal ? 0 : 16);
      regions.push(
        region('person n name', w, (ts.body.size + 5) * 1.25 * 2, ts.body.size + 5, (ts.body.size + 5) * 1.25, { weight: 'bold' }),
        region('person n detail', w, B.h - 22 - 120 - 16 - (ts.body.size + 5) * 1.25 - ts.caption.size * 1.3 - 6 - 10, ts.caption.size + 1, (ts.caption.size + 1) * 1.35),
      );
      break;
    }
    case 'funnel':
      regions.push(region('stage n label', B.w * 0.42, B.h / 5, ts.caption.size + 1, (ts.caption.size + 1) * 1.3, { weight: 'bold' }));
      break;
    case 'agenda': {
      const rows = 3;
      const h = Math.min(96, (B.h - 14 * (rows - 1)) / rows);
      regions.push({ ...region('item n', col(2) - 2 * pad - 68, h - 16, ts.body.size + 1, (ts.body.size + 1) * 1.3), items: 6 });
      break;
    }
    case 'closing': {
      const size = Math.max(ts.title.size, 36);
      const contactH = ts.caption.size * 1.5;
      const top = field.y + 36 + size * 1.15 * 2 + 28 + 28;
      const bottom = field.y + field.h - contactH - 12;
      regions.push(
        region('closing line', field.w, size * 1.15 * 2, size, size * 1.15, { weight: 'bold' }),
        { ...region('next step n', field.w - 44, 52 - 6, ts.body.size, ts.body.size * 1.3), items: Math.max(0, Math.floor((bottom - top) / Math.min(52, ts.body.size * 1.3 + 6))) },
        region('contact', field.w, contactH, ts.caption.size, contactH),
      );
      break;
    }
  }
  return { layout, regions };
}

const round = (v: number): number => Math.round(v * 100) / 100;
