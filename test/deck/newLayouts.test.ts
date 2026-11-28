// The layouts added with themes as data: validation, regions, findings at the limits.

import { validateDeckSpec, type DeckSlide, type DeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import {
  STAGE_HEIGHT, STAGE_WIDTH, builtinTheme, richBodyFrame, deckThemeFromTokens, layoutDeck,
  type DrawnElement, type Frame, type SceneElement, type TextElement,
} from '../../src/deck/layout';
import { layoutsDeck, sentence } from './fixtures/decks';

const { metrics } = loadBundledFonts();
const src = [{ documentId: 'doc-1', title: 'Review' }];
const deckOf = (...slides: Array<Partial<DeckSlide> & { layout: DeckSlide['layout'] }>): unknown => ({
  title: 'T', slides: slides.map((s, i) => ({ id: `x${i}`, title: 'A title', sources: src, ...s })),
});
const errorsOf = (spec: unknown): string[] => { const r = validateDeckSpec(spec); return r.ok ? [] : r.errors; };
const valid = (spec: unknown): DeckSpec => { const r = validateDeckSpec(spec); if (!r.ok) throw new Error(r.errors.join('; ')); return r.spec; };

const EPS = 0.011;
const inside = (f: Frame, r: Frame): boolean => f.x >= r.x - EPS && f.y >= r.y - EPS && f.x + f.w <= r.x + r.w + EPS && f.y + f.h <= r.y + r.h + EPS;
const STAGE = { x: 0, y: 0, w: STAGE_WIDTH, h: STAGE_HEIGHT };
function frameOf(e: SceneElement | DrawnElement): Frame {
  switch (e.kind) {
    case 'line': return { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) };
    case 'circle': return { x: e.cx - e.r, y: e.cy - e.r, w: 2 * e.r, h: 2 * e.r };
    case 'polyline': case 'polygon': {
      const xs = e.points.map((p) => p[0]); const ys = e.points.map((p) => p[1]);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    default: return { x: e.x, y: e.y, w: e.w, h: e.h };
  }
}
const textFits = (t: TextElement): boolean => t.usedHeight <= t.h + EPS && t.paragraphs.every((p) => p.lines.every((l) => l.dx >= -EPS && l.dx + l.width <= t.w + EPS));

describe('validation of the new layouts', () => {
  it('accepts the fixture deck, and keeps each payload on its own layout', () => {
    expect(errorsOf(layoutsDeck)).toEqual([]);
    expect(errorsOf(deckOf({ layout: 'bullets', bullets: ['a'], figures: [{ value: '1', label: 'a' }, { value: '2', label: 'b' }] })))
      .toEqual(["slides[0].figures: only 'key-figures', 'big-number', 'kpi' slides may carry figures"]);
    for (const [layout, field] of [['key-figures', 'figures'], ['table', 'table'], ['comparison', 'comparison'], ['timeline', 'timeline'], ['agenda', 'agenda'], ['closing', 'closing']] as const) {
      expect(errorsOf(deckOf({ layout }))).toEqual([`slides[0]: a '${layout}' slide needs ${field}`]);
    }
  });

  it('key-figures: two to four, short values, labels required, no unknown fields', () => {
    const fig = (value: string, label = 'Label') => ({ value, label });
    expect(errorsOf(deckOf({ layout: 'key-figures', figures: [fig('1')] }))).toEqual(['slides[0].figures: 1 figures, expected 2 to 4']);
    expect(errorsOf(deckOf({ layout: 'key-figures', figures: [fig('1'), fig('2'), fig('3'), fig('4'), fig('5')] }))).toEqual(['slides[0].figures: 5 figures, expected 2 to 4']);
    expect(errorsOf(deckOf({ layout: 'key-figures', figures: [fig('1234567890123'), { value: '2', label: '', delta: 'x'.repeat(25), extra: 1 } as never] }))).toEqual([
      'slides[0].figures[0].value: longer than 12 characters',
      "slides[0].figures[1]: unknown field 'extra'",
      'slides[0].figures[1].label: required',
      'slides[0].figures[1].delta: longer than 24 characters',
    ]);
  });

  it('table: header of 1 to 5, up to 8 rows of the same width, short cells', () => {
    const header = ['a', 'b'];
    expect(errorsOf(deckOf({ layout: 'table', table: { header, rows: Array.from({ length: 9 }, () => ['1', '2']) } }))).toEqual(['slides[0].table.rows: 9 rows, the cap is 8']);
    expect(errorsOf(deckOf({ layout: 'table', table: { header: ['1', '2', '3', '4', '5', '6'], rows: [['1', '2', '3', '4', '5', '6']] } })))
      .toEqual(['slides[0].table.header: 6 items, the cap is 5', 'slides[0].table.rows[0]: 6 cells for 5 columns']);
    expect(errorsOf(deckOf({ layout: 'table', table: { header, rows: [['1'], ['x'.repeat(41), '']] } })))
      .toEqual(['slides[0].table.rows[0]: 1 cells for 2 columns', 'slides[0].table.rows[1][0]: longer than 40 characters']);
    expect(errorsOf(deckOf({ layout: 'table', table: { header, rows: [] } }))).toEqual(['slides[0].table.rows: at least one row is required']);
  });

  it('comparison: two titled sides with points, a short verdict', () => {
    const side = { title: 'Left', points: ['a'] };
    expect(errorsOf(deckOf({ layout: 'comparison', comparison: { left: side, right: { title: '', points: [] }, verdict: 'v'.repeat(141) } }))).toEqual([
      'slides[0].comparison.right.title: required',
      'slides[0].comparison.right.points: 0 items, at least 1 needed',
      'slides[0].comparison.verdict: longer than 140 characters',
    ]);
    expect(errorsOf(deckOf({ layout: 'comparison', comparison: { left: side, right: { ...side, points: ['1', '2', '3', '4', '5', '6'] } } })))
      .toEqual(['slides[0].comparison.right.points: 6 items, the cap is 5']);
  });

  it('timeline: three to six dated steps', () => {
    const step = { date: 'June', label: 'Start' };
    expect(errorsOf(deckOf({ layout: 'timeline', timeline: [step, step] }))).toEqual(['slides[0].timeline: 2 steps, expected 3 to 6']);
    expect(errorsOf(deckOf({ layout: 'timeline', timeline: [step, step, { date: '', label: 'x'.repeat(41) }] })))
      .toEqual(['slides[0].timeline[2].date: required', 'slides[0].timeline[2].label: longer than 40 characters']);
  });

  it('agenda: up to six items, current must name one', () => {
    expect(errorsOf(deckOf({ layout: 'agenda', agenda: { items: ['1', '2', '3', '4', '5', '6', '7'] } }))).toEqual(['slides[0].agenda.items: 7 items, the cap is 6']);
    expect(errorsOf(deckOf({ layout: 'agenda', agenda: { items: ['a', 'b'], current: 2 } }))).toEqual(['slides[0].agenda.current: must be the 0-based position of one of the 2 items']);
    expect(errorsOf(deckOf({ layout: 'agenda', agenda: { items: ['a', 'b'], current: 1 } }))).toEqual([]);
  });

  it('closing: a line, up to three next steps, a contact line', () => {
    expect(errorsOf(deckOf({ layout: 'closing', closing: { line: '', nextSteps: ['a', 'b', 'c', 'd'], contact: 'c'.repeat(101) } }))).toEqual([
      'slides[0].closing.line: required',
      'slides[0].closing.nextSteps: 4 items, the cap is 3',
      'slides[0].closing.contact: longer than 100 characters',
    ]);
  });

  it('charts: stacked-bar and pie; a pie takes one series of non-negative values and at most six slices', () => {
    const chart = (c: object) => errorsOf(deckOf({ layout: 'chart', chart: c as never }));
    expect(chart({ kind: 'stacked-bar', labels: ['a', 'b'], series: [{ name: 's', values: [1, -2] }, { name: 't', values: [3, 4] }] })).toEqual([]);
    expect(chart({ kind: 'pie', labels: ['a', 'b'], series: [{ name: 's', values: [1, 2] }] })).toEqual([]);
    expect(chart({ kind: 'area', labels: ['a'], series: [{ name: 's', values: [1] }] })).toEqual(["slides[0].chart.kind: must be 'bar', 'line', 'stacked-bar' or 'pie'", "slides[0]: a 'chart' slide needs a chart"]);
    expect(chart({ kind: 'pie', labels: ['a', 'b'], series: [{ name: 's', values: [1, -2] }] })).toEqual(["slides[0].chart.series[0].values: a pie's values must be 0 or more", "slides[0]: a 'chart' slide needs a chart"]);
    expect(chart({ kind: 'pie', labels: ['a', 'b'], series: [{ name: 's', values: [0, 0] }] })).toEqual(['slides[0].chart.series[0].values: a pie needs at least one value above 0', "slides[0]: a 'chart' slide needs a chart"]);
    expect(chart({ kind: 'pie', labels: ['a', 'b'], series: [{ name: 's', values: [1, 2] }, { name: 't', values: [1, 2] }] })).toEqual(['slides[0].chart.series: a pie takes exactly one series']);
    expect(chart({ kind: 'pie', labels: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], series: [{ name: 's', values: [1, 2, 3, 4, 5, 6, 7] }] })).toEqual(['slides[0].chart.labels: a pie takes at most 6 slices']);
  });
});

describe('layout of the new layouts', () => {
  const themes = {
    product: builtinTheme('product'),
    engineering: builtinTheme('engineering'),
    tokens: { ...deckThemeFromTokens({ primary: '#5a61ff', textPrimary: '#0f172a', textSecondary: '#475569', background: '#f8fafc', surface: '#ffffff', border: '#e2e8f0', radiusMd: '6px' }, { accent: '#0B7A75', logoAssetId: 'logo' }).theme },
  };

  it.each(Object.keys(themes))('the fixture deck lays out with no findings and everything inside the stage and the body (%s)', (name) => {
    const theme = themes[name as keyof typeof themes];
    const { scenes, findings } = layoutDeck(layoutsDeck, theme, metrics);
    expect(findings).toEqual([]);
    const body = richBodyFrame(theme);
    // Colour fields and full-bleed images compose on the whole stage, not the body region.
    const fullBleed = new Set(['title', 'section', 'closing', 'big-quote', 'image-text', 'image-full']);
    for (const s of scenes) {
      const bleed = fullBleed.has(layoutsDeck.slides.find((x) => x.id === s.id)?.layout ?? '');
      for (const e of s.elements) {
        // Decorations from the graphics library sit behind the content and may bleed off the edge.
        if (e.kind === 'path' && e.graphic) continue;
        // The colour fields' decorative discs run off the edge on purpose; the painters clip to the stage.
        if (!(bleed && e.kind === 'ellipse')) expect({ slide: s.id, kind: e.kind, inStage: inside(frameOf(e), STAGE) }).toEqual({ slide: s.id, kind: e.kind, inStage: true });
        if (e.kind === 'text') expect({ slide: s.id, role: e.role, fits: textFits(e) }).toEqual({ slide: s.id, role: e.role, fits: true });
        const furniture = bleed || e.kind === 'image' || (e.kind === 'text' && ['title', 'eyebrow', 'footer'].includes(e.role) && e.y < body.y) || (e.kind === 'text' && e.role === 'footer') || (e.kind === 'rect' && e.y < body.y);
        if (!furniture) expect({ slide: s.id, kind: e.kind, inBody: inside(frameOf(e), body) }).toEqual({ slide: s.id, kind: e.kind, inBody: true });
        if (e.kind === 'chart' || e.kind === 'table') for (const p of e.parts) expect(inside(frameOf(p), e)).toBe(true);
      }
    }
  });

  it('every new slide keeps the sources rule: its notes cite it and the Sources slide lists it', () => {
    const { scenes } = layoutDeck(layoutsDeck, builtinTheme(), metrics);
    for (const s of scenes.slice(0, -1)) expect(s.notes).toMatch(/Sources:\n- Quarterly operating review, part \d/);
    expect(scenes.at(-1)!.id).toBe('sources');
  });

  it('the table is native data with a header row; the charts carry their kind and pie colours', () => {
    const { scenes } = layoutDeck(layoutsDeck, builtinTheme(), metrics);
    const table = scenes[2]!.elements.find((e) => e.kind === 'table');
    // A header band in the accent, then zebra rows in the accent's tint.
    expect(table && table.kind === 'table' && table.rows[0]!.fill).toBe('#6D4AFF');
    expect(table && table.kind === 'table' && new Set(table.rows.slice(1).map((r) => r.fill)).size).toBe(2);
    expect(table && table.kind === 'table' && table.rows).toHaveLength(7);
    const stacked = scenes[5]!.elements.find((e) => e.kind === 'chart');
    expect(stacked).toMatchObject({ chartKind: 'stacked-bar', axis: { min: 0, max: 1250, step: 250 } });
    const pie = scenes[6]!.elements.find((e) => e.kind === 'chart');
    expect(pie).toMatchObject({ chartKind: 'pie', pointColors: ['#6D4AFF', '#12B5A5', '#F5A524', '#E5484D'] });
  });

  it('reports overflow at the limits instead of shrinking', () => {
    const spec = valid(deckOf(
      { layout: 'key-figures', figures: [{ value: '$123,456,789', label: sentence(60, 1) }, { value: '2', label: 'b' }, { value: '3', label: 'c' }, { value: '4', label: 'd' }] },
      { layout: 'table', table: { header: ['A', 'B', 'C', 'D', 'E'], rows: Array.from({ length: 8 }, (_r, i) => Array.from({ length: 5 }, (_c, j) => sentence(40, i + j))) } },
      { layout: 'comparison', comparison: { left: { title: 'L', points: Array.from({ length: 5 }, (_p, i) => sentence(120, i)) }, right: { title: 'R', points: ['a'] }, verdict: sentence(140, 2) } },
      { layout: 'timeline', timeline: Array.from({ length: 6 }, (_s, i) => ({ date: 'September 2026', label: sentence(40, i), detail: sentence(80, i) })) },
      { layout: 'agenda', agenda: { items: Array.from({ length: 6 }, (_s, i) => sentence(80, i)) } },
      { layout: 'closing', closing: { line: sentence(100, 1), nextSteps: [sentence(120, 1), sentence(120, 2), sentence(120, 3)], contact: sentence(100, 4) } },
    ));
    const { findings, scenes } = layoutDeck(spec, builtinTheme(), metrics);
    const where = new Set(findings.filter((f) => f.kind === 'overflow').map((f) => `${f.slideId}:${f.region.replace(/\d+/g, 'n')}`));
    // Hero numbers step down to 52% and timeline labels to 80% before they are findings, so these two now fit.
    expect([...where].sort()).toEqual(expect.arrayContaining(['x1:table', 'x2:left points', 'x2:verdict', 'x5:closing line']));
    for (const f of findings.filter((x) => x.kind === 'overflow')) expect(f.byPoints).toBeGreaterThan(0);
    // Nothing shrinks below the floor: body text keeps at least the theme's body size, except narrow
    // timeline cards, which step down to 80% rather than break a word.
    const floor = builtinTheme().typeScale.body.size;
    for (const s of scenes) for (const e of s.elements) if (e.kind === 'text' && e.role === 'body') expect(e.size).toBeGreaterThanOrEqual(s.id === 'x3' ? Math.round(floor * 0.8) : floor);
  });
});
