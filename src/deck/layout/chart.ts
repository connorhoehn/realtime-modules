// Charts and tables: data for the native PowerPoint objects plus drawn parts
// for SVG and PDF, from the same decisions.

import type { DeckChart } from '../DeckSpec';
import type { ChartElement, DrawnElement, Frame, TableCell, TableElement } from './scene';
import { RULES, type LayoutTheme } from './rules';
import { EPSILON, label, r2, setText, type FitContext } from './text';

const clean = (v: number): number => Number(v.toPrecision(12));

/**
 * A value axis with at most five steps of 1, 2, 2.5 or 5 times a power of ten.
 * It includes zero unless `zero` is false (then it is fitted to the values,
 * on steps of 1, 2 or 5 so a cut axis never labels 102.5).
 */
export function niceAxis(values: number[], o: { zero?: boolean } = {}): { min: number; max: number; step: number } {
  const zero = o.zero ?? true;
  let lo = zero ? Math.min(0, ...values) : Math.min(...values);
  let hi = zero ? Math.max(0, ...values) : Math.max(...values);
  if (hi === lo) { if (zero) hi = lo + 1; else { lo -= Math.max(1, Math.abs(lo) * 0.1); hi += Math.max(1, Math.abs(hi) * 0.1); } }
  const p = 10 ** Math.floor(Math.log10((hi - lo) / 5));
  const step = (zero ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10]).map((k) => clean(k * p)).find((s) => Math.ceil(hi / s - EPSILON) - Math.floor(lo / s + EPSILON) <= 5) ?? clean(10 * p);
  lo = clean(step * Math.floor(lo / step + EPSILON));
  hi = clean(step * Math.ceil(hi / step - EPSILON));
  return { min: lo, max: hi, step };
}

/**
 * Whether a chart's value axis starts at zero. Bars always do: a bar's length is
 * its value, so a cut axis misstates it. A line reads by its shape, so when
 * every value sits on one side of zero and their spread is under half the
 * largest magnitude, zero would flatten the line into a band; the axis is
 * fitted to the values instead (and the tick labels show where it starts).
 */
export function axisIncludesZero(kind: DeckChart['kind'], values: number[]): boolean {
  if (kind !== 'line' || !values.length) return true;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  if (lo <= 0 && hi >= 0) return true;
  return hi - lo >= 0.5 * Math.max(Math.abs(lo), Math.abs(hi));
}

export function layoutChart(ctx: FitContext, theme: LayoutTheme, data: DeckChart, frame: Frame): ChartElement {
  if (data.kind === 'pie') return layoutPie(ctx, theme, data, frame);
  const { m } = ctx;
  const font = theme.font;
  const fs = RULES.chartFontSize;
  const parts: DrawnElement[] = [];
  const colors = data.series.map((_s, i) => theme.series[i % theme.series.length]!);
  const legend = data.series.length > 1;
  const legendH = legend ? 22 : 0;
  const labelH = 18;
  const stacked = data.kind === 'stacked-bar';
  // A stacked axis must hold each label's positive and negative totals.
  const extent = stacked
    ? data.labels.flatMap((_l, i) => [
      data.series.reduce((a, s) => a + Math.max(0, s.values[i]!), 0),
      data.series.reduce((a, s) => a + Math.min(0, s.values[i]!), 0),
    ])
    : data.series.flatMap((s) => s.values);
  const zero = axisIncludesZero(data.kind, extent);
  // A fitted axis keeps a margin of the values' spread (half below, a quarter above, never past zero),
  // so the line shows its shape without blowing a small change up to the full height.
  const spread = Math.max(...extent) - Math.min(...extent);
  const fitted = zero ? extent : [Math.min(...extent) - spread * 0.5, Math.max(...extent) + spread * 0.25].map((v) => (Math.min(...extent) > 0 ? Math.max(0, v) : Math.min(0, v)));
  const axis = niceAxis(zero ? extent : [...extent, ...fitted], { zero });
  const steps = Math.round((axis.max - axis.min) / axis.step);
  const ticks = Array.from({ length: steps + 1 }, (_v, i) => clean(axis.min + i * axis.step));
  const tickW = Math.max(...ticks.map((t) => m.width(font.embedded, 'regular', String(t), fs)));
  const plot = { x: frame.x + tickW + 8, y: frame.y + 8, w: 0, h: 0 };
  plot.w = frame.x + frame.w - plot.x;
  plot.h = frame.y + frame.h - legendH - labelH - 6 - plot.y;
  const yOf = (v: number): number => plot.y + plot.h - ((v - axis.min) / (axis.max - axis.min)) * plot.h;
  const zeroY = yOf(0);
  const text = { font, size: fs, color: theme.muted };

  for (const t of ticks) {
    parts.push({ kind: 'line', x1: r2(plot.x), y1: r2(yOf(t)), x2: r2(plot.x + plot.w), y2: r2(yOf(t)), color: t === 0 ? theme.muted : theme.grid, width: t === 0 ? 1 : 0.75 });
    parts.push(label(m, { ...text, text: String(t), x: plot.x - 6, baselineY: yOf(t) + 4, anchor: 'end' }));
  }

  const n = data.labels.length;
  const slot = plot.w / n;
  const widest = Math.max(...data.labels.map((l) => m.width(font.embedded, 'regular', l, fs)));
  const labelEvery = widest > slot - 4 ? Math.ceil((widest + 4) / slot) : 1;
  if (labelEvery > 1) {
    ctx.findings.push({
      slideId: ctx.slideId, kind: 'crowded', region: 'chart',
      detail: `chart labels: the widest is ${r2(widest)}pt in a ${r2(slot)}pt slot, so every ${labelEvery}${labelEvery === 2 ? 'nd' : labelEvery === 3 ? 'rd' : 'th'} label is shown`,
    });
  }
  data.labels.forEach((l, i) => {
    if (i % labelEvery === 0) parts.push(label(m, { ...text, text: l, x: plot.x + slot * (i + 0.5), baselineY: plot.y + plot.h + 15, anchor: 'middle' }));
  });

  if (stacked) {
    const bw = slot / 1.6;
    data.labels.forEach((_l, i) => {
      let up = 0;
      let down = 0;
      const x = plot.x + slot * i + (slot - bw) / 2;
      data.series.forEach((s, si) => {
        const v = s.values[i]!;
        if (v === 0) return;
        const from = v > 0 ? up : down;
        const to = from + v;
        if (v > 0) up = to; else down = to;
        const top = Math.min(yOf(from), yOf(to));
        parts.push({ kind: 'rect', x: r2(x), y: r2(top), w: r2(bw), h: r2(Math.abs(yOf(to) - yOf(from))), fill: colors[si]!, stroke: null });
      });
    });
  } else if (data.kind === 'bar') {
    const group = slot / 1.6;
    const bw = group / data.series.length;
    data.series.forEach((s, si) => s.values.forEach((v, i) => {
      const x = plot.x + slot * i + (slot - group) / 2 + bw * si;
      const top = Math.min(yOf(v), zeroY);
      parts.push({ kind: 'rect', x: r2(x), y: r2(top), w: r2(bw), h: r2(Math.abs(zeroY - yOf(v))), fill: colors[si]!, stroke: null });
    }));
  } else {
    data.series.forEach((s, si) => {
      const pts = s.values.map((v, i): [number, number] => [r2(plot.x + slot * (i + 0.5)), r2(yOf(v))]);
      parts.push({ kind: 'polyline', points: pts, color: colors[si]!, width: RULES.chartLineWidth });
      for (const [cx, cy] of pts) parts.push({ kind: 'circle', cx, cy, r: 4, fill: colors[si]! });
    });
  }

  if (legend) {
    const items = data.series.map((s) => ({ name: s.name, w: 12 + m.width(font.embedded, 'regular', s.name, fs) }));
    const total = items.reduce((a, b) => a + b.w, 0) + 16 * (items.length - 1);
    let lx = frame.x + (frame.w - total) / 2;
    const ly = frame.y + frame.h - 6;
    items.forEach((it, si) => {
      parts.push({ kind: 'rect', x: r2(lx), y: r2(ly - 8), w: 8, h: 8, fill: colors[si]!, stroke: null });
      parts.push(label(m, { ...text, text: it.name, x: lx + 12, baselineY: ly, anchor: 'start' }));
      lx += it.w + 16;
    });
  }

  return {
    kind: 'chart', x: r2(frame.x), y: r2(frame.y), w: r2(frame.w), h: r2(frame.h),
    chartKind: data.kind,
    labels: [...data.labels],
    series: data.series.map((s, i) => ({ name: s.name, values: [...s.values], color: colors[i]! })),
    axis, labelEvery, legend, font, fontSize: fs, textColor: theme.muted, lineWidth: RULES.chartLineWidth, parts,
  };
}

/** A table whose columns split `frame.w` by `shares`; row heights come from the wrapped cells. */
/** Table options: zebra fill for alternate body rows, a heavier rule under the header, and type. */
export interface TableLook {
  zebra?: string | null;
  headerRule?: string | null;
  fontSize?: number;
  padding?: number;
}

export function layoutTable(ctx: FitContext, theme: LayoutTheme, rows: TableCell[][], shares: number[], frame: Frame, headerFill: string, look: TableLook = {}): TableElement {
  const fs = look.fontSize ?? RULES.tableFontSize;
  const pad = look.padding ?? RULES.tablePadding;
  const columns = shares.map((s) => frame.w * s);
  const parts: DrawnElement[] = [];
  const outRows: TableElement['rows'] = [];
  let y = frame.y;
  rows.forEach((cells, ri) => {
    let x = frame.x;
    const boxes = cells.map((c, ci) => {
      const box = setText(ctx.m, {
        frame: { x: x + pad, y: y + pad, w: columns[ci]! - 2 * pad, h: 0 },
        role: 'table-cell', font: theme.font, style: c.style, size: fs, color: c.color,
        lineHeight: fs * RULES.tablePitch, paragraphs: [{ text: c.text, ...(c.link ? { link: c.link } : {}) }],
      });
      x += columns[ci]!;
      return box;
    });
    const height = Math.max(...boxes.map((b) => b.usedHeight)) + 2 * pad;
    const fill = ri === 0 ? headerFill : look.zebra && ri % 2 === 0 ? look.zebra : null;
    if (fill) parts.push({ kind: 'rect', x: r2(frame.x), y: r2(y), w: r2(frame.w), h: r2(height), fill, stroke: null });
    for (const b of boxes) parts.push({ ...b, h: r2(height - 2 * pad) });
    const headRule = ri === 0 && look.headerRule;
    parts.push({ kind: 'line', x1: r2(frame.x), y1: r2(y + height), x2: r2(frame.x + frame.w), y2: r2(y + height), color: headRule || theme.grid, width: headRule ? 1.5 : 0.75 });
    outRows.push({ height: r2(height), fill, cells: cells.map((c) => ({ ...c })) });
    y += height;
  });
  const used = y - frame.y;
  if (used - frame.h > EPSILON) {
    ctx.findings.push({ slideId: ctx.slideId, kind: 'overflow', region: 'table', detail: `table: ${rows.length} rows need ${r2(used)}pt of a ${r2(frame.h)}pt region`, byPoints: r2(used - frame.h) });
  }
  return {
    kind: 'table', x: r2(frame.x), y: r2(frame.y), w: r2(frame.w), h: r2(used),
    columns: columns.map(r2), rows: outRows, font: theme.font, fontSize: fs, padding: pad, ruleColor: theme.grid, parts,
  };
}

/** A pie: wedges as filled polygons from the top, clockwise, and a legend to the right with each share. */
function layoutPie(ctx: FitContext, theme: LayoutTheme, data: DeckChart, frame: Frame): ChartElement {
  const { m } = ctx;
  const font = theme.font;
  const fs = RULES.chartFontSize + 3;
  const values = data.series[0]!.values;
  const total = values.reduce((a, v) => a + v, 0);
  const colors = data.labels.map((_l, i) => theme.series[i % theme.series.length]!);
  const parts: DrawnElement[] = [];
  const r = Math.min(frame.h / 2 - 8, frame.w / 4);
  const cx = frame.x + 8 + r;
  const cy = frame.y + frame.h / 2;
  let start = -Math.PI / 2;
  values.forEach((v, i) => {
    if (v <= 0) return;
    const sweep = (v / total) * 2 * Math.PI;
    const n = Math.max(2, Math.ceil(sweep / (Math.PI / 60)));
    const pts: Array<[number, number]> = sweep >= 2 * Math.PI - EPSILON ? [] : [[r2(cx), r2(cy)]];
    for (let k = 0; k <= n; k += 1) {
      const a = start + (sweep * k) / n;
      pts.push([r2(cx + r * Math.cos(a)), r2(cy + r * Math.sin(a))]);
    }
    parts.push({ kind: 'polygon', points: pts, fill: colors[i]! });
    start += sweep;
  });

  const text = { font, size: fs, color: theme.text };
  const lx = cx + r + 36;
  const rowH = fs * 1.8;
  const legendW = frame.x + frame.w - lx;
  const rows = data.labels.map((l, i) => `${l} · ${Math.round((values[i]! / total) * 100)}%`);
  const top = cy - (rows.length * rowH) / 2;
  const widest = Math.max(...rows.map((t) => m.width(font.embedded, 'regular', t, fs)));
  if (widest + 18 > legendW + EPSILON) {
    ctx.findings.push({ slideId: ctx.slideId, kind: 'overflow', region: 'chart legend', detail: `pie legend: the widest entry needs ${r2(widest + 18)}pt of ${r2(legendW)}pt`, byPoints: r2(widest + 18 - legendW) });
  }
  rows.forEach((t, i) => {
    const y = top + rowH * i + rowH / 2;
    parts.push({ kind: 'rect', x: r2(lx), y: r2(y - 6), w: 12, h: 12, fill: colors[i]!, stroke: null });
    parts.push(label(m, { ...text, text: t, x: lx + 18, baselineY: y + fs * 0.35, anchor: 'start' }));
  });

  return {
    kind: 'chart', x: r2(frame.x), y: r2(frame.y), w: r2(frame.w), h: r2(frame.h),
    chartKind: 'pie',
    labels: [...data.labels],
    series: [{ name: data.series[0]!.name, values: [...values], color: colors[0]! }],
    pointColors: colors,
    axis: { min: 0, max: total, step: total }, labelEvery: 1, legend: true, font, fontSize: fs, textColor: theme.text, lineWidth: 0, parts,
  };
}
