// layoutDeck: determinism, regions, findings, and the fitting boundaries.

import { validateDeckSpec, type DeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import {
  GEOMETRY, STAGE_HEIGHT, STAGE_WIDTH, builtinTheme, layoutDeck, richBodyFrame, richTitleZone, layoutTheme, metricsFromTables, niceAxis, sceneFaces,
  type DrawnElement, type FontMetrics, type Frame, type SceneElement, type TextElement,
} from '../../src/deck/layout';
import { Measurer } from '../../src/deck/layout/metrics';
import { fitBody, fitTitle, setText, type FitContext } from '../../src/deck/layout/text';
import type { LayoutFinding } from '../../src/deck/layout/scene';
import { DECKS, chartDeck, longDeck, shortDeck } from './fixtures/decks';

const { metrics } = loadBundledFonts();
const lay = (spec: DeckSpec) => layoutDeck(spec, layoutTheme(spec.theme), metrics);

/** A monospace face: every character is half an em wide, ascent 0.8 em, descent 0.2 em. */
const mono = (): FontMetrics => {
  const table = { unitsPerEm: 1000, ascent: 800, descent: 200, advances: {}, fallbackAdvance: 500 };
  return metricsFromTables({ Mono: { regular: table, bold: table, italic: table } });
};
const MONO = { office: 'Courier New', embedded: 'Mono' };

const EPS = 0.011;
const inside = (f: Frame, r: Frame): boolean =>
  f.x >= r.x - EPS && f.y >= r.y - EPS && f.x + f.w <= r.x + r.w + EPS && f.y + f.h <= r.y + r.h + EPS;
const STAGE = { x: 0, y: 0, w: STAGE_WIDTH, h: STAGE_HEIGHT };

function frameOf(e: SceneElement | DrawnElement): Frame {
  switch (e.kind) {
    case 'line': return { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) };
    case 'circle': return { x: e.cx - e.r, y: e.cy - e.r, w: 2 * e.r, h: 2 * e.r };
    case 'polyline':
    case 'polygon': {
      const xs = e.points.map((p) => p[0]); const ys = e.points.map((p) => p[1]);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    default: return { x: e.x, y: e.y, w: e.w, h: e.h };
  }
}

/** Every line sits inside its box horizontally, and the box's content fits its height. */
function textFits(t: TextElement): boolean {
  return t.usedHeight <= t.h + EPS && t.paragraphs.every((p) => p.lines.every((l) => l.dx >= -EPS && l.dx + l.width <= t.w + EPS));
}

describe('layoutDeck', () => {
  it('the fixture decks are valid DeckSpecs', () => {
    for (const spec of Object.values(DECKS)) expect(validateDeckSpec(spec).ok).toBe(true);
  });

  it('is deterministic: the same input gives deep-equal, byte-identical scenes', () => {
    for (const spec of Object.values(DECKS)) {
      const a = lay(spec);
      const b = layoutDeck(structuredClone(spec), layoutTheme(spec.theme), loadBundledFonts().metrics);
      expect(b).toEqual(a);
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    }
  });

  it('one scene per slide plus Sources, each with a footer, notes and the theme background', () => {
    const { scenes } = lay(shortDeck);
    expect(scenes.map((s) => s.id)).toEqual([...shortDeck.slides.map((s) => s.id), 'sources']);
    expect(scenes.map((s) => s.index)).toEqual(scenes.map((_s, i) => i));
    for (const s of scenes) {
      const foot = s.elements.at(-1) as TextElement;
      expect(foot.role).toBe('footer');
      expect(foot.paragraphs[0]!.text).toBe(`Platform review · ${s.index + 1} / ${scenes.length}`);
      // The cover and the section divider are colour fields in the accent; every other slide is on the background.
      expect(s.background).toBe(s.id === 's1' || s.id === 's5' ? '#6D4AFF' : '#FFFFFF');
      expect(s.notes).toContain('Sources:\n- ');
    }
    expect(scenes[5]!.notes.startsWith('Read the quote, then pause.\n\nSources:')).toBe(true);
  });

  it('the short deck has no findings, and every element stays inside the stage and its region', () => {
    const { scenes, findings } = lay(shortDeck);
    // The image slide has no asset: a placeholder is drawn and that is reported.
    expect(findings).toEqual([expect.objectContaining({ slideId: 's7', kind: 'image-missing', region: 'image' })]);
    const theme = layoutTheme('product');
    const body = richBodyFrame(builtinTheme('product'));
    const zone = richTitleZone(builtinTheme('product'));
    const head = { ...zone, y: zone.y - 30, h: zone.h + 30 };
    const fields = new Set(['s1', 's5']);
    expect(theme.font.embedded).toBe('Carlito');
    const kinds = new Set<string>();
    for (const s of scenes) {
      for (const e of s.elements) {
        kinds.add(e.kind);
        // Decorations from the graphics library sit behind the content and may bleed off the edge.
        if (e.kind === 'path' && e.graphic) continue;
        // The colour fields' decorative discs run off the edge on purpose; the painters clip to the stage.
        if (!(fields.has(s.id) && e.kind === 'ellipse')) expect({ slide: s.id, kind: e.kind, inStage: inside(frameOf(e), STAGE) }).toEqual({ slide: s.id, kind: e.kind, inStage: true });
        if (e.kind === 'text') {
          expect({ slide: s.id, role: e.role, fits: textFits(e) }).toEqual({ slide: s.id, role: e.role, fits: true });
          const region = e.role === 'title' || e.role === 'eyebrow' ? head : e.role === 'footer' ? GEOMETRY.footer : body;
          if (!fields.has(s.id) && e.role !== 'subtitle') expect({ slide: s.id, role: e.role, inRegion: inside(e, region) }).toEqual({ slide: s.id, role: e.role, inRegion: true });
        }
        if (e.kind === 'chart' || e.kind === 'table') {
          expect(inside(e, body)).toBe(true);
          for (const p of e.parts) {
            expect({ slide: s.id, part: p.kind, inParent: inside(frameOf(p), e) }).toEqual({ slide: s.id, part: p.kind, inParent: true });
            if (p.kind === 'text') expect(textFits(p)).toBe(true);
          }
        }
      }
    }
    expect([...kinds].sort()).toEqual(['chart', 'ellipse', 'image', 'line', 'path', 'rect', 'table', 'text']);
  });

  it('uses the theme font pair on every text element', () => {
    for (const spec of [shortDeck, chartDeck]) {
      const pair = layoutTheme(spec.theme).font;
      for (const s of lay(spec).scenes) for (const face of sceneFaces(s)) expect(face.split('|')[0]).toBe(pair.embedded);
    }
    expect(layoutTheme('product').font).toEqual({ office: 'Calibri', embedded: 'Carlito' });
    expect(layoutTheme('plain').font).toEqual({ office: 'Arial', embedded: 'Liberation Sans' });
  });

  it('reports the long-text deck honestly: titles wrapped, bodies overflowing, nothing shrunk', () => {
    const { findings, scenes } = lay(longDeck);
    // Region names with their numbers folded: each overflowing body is named, none is cut or shrunk.
    const where = new Set(findings.map((f) => `${f.slideId} ${f.kind} ${f.region.replace(/\d+/g, 'n')}`));
    expect([...where]).toEqual(expect.arrayContaining([
      'l2 overflow bullet n', 'l3 overflow left column', 'l3 overflow right column', 'l5 overflow chart caption',
    ]));
    expect(findings.some((f) => f.kind === 'title-wrapped')).toBe(true);
    // A title past its line limit is an overflow by lines; every other overflow says by how many points.
    for (const f of findings.filter((x) => x.kind === 'overflow' && x.region !== 'title')) expect(f.byPoints).toBeGreaterThan(0);
    expect(findings).toMatchSnapshot();
    // Body text keeps at least its size even when it overflows.
    for (const s of scenes) for (const e of s.elements) if (e.kind === 'text' && e.role === 'body') expect(e.size).toBeGreaterThanOrEqual(builtinTheme('product').typeScale.body.size);
  });

  it('thins crowded chart labels and passes the same skip to the chart element', () => {
    const { findings, scenes } = lay(chartDeck);
    expect(findings).toEqual([expect.objectContaining({ slideId: 'c2', kind: 'crowded', region: 'chart' })]);
    const chart = scenes[1]!.elements.find((e) => e.kind === 'chart');
    expect(chart).toMatchObject({ kind: 'chart', labelEvery: 2, legend: true, axis: { min: 0, max: 250, step: 50 } });
  });

  it('throws on a missing face instead of guessing a width', () => {
    expect(() => layoutDeck(shortDeck, layoutTheme('product'), metricsFromTables({}))).toThrow('no font metrics for Carlito bold');
  });

  it.each(Object.keys(DECKS))('scene snapshot: %s deck', (name) => {
    expect(lay(DECKS[name as keyof typeof DECKS])).toMatchSnapshot();
  });
});

describe('fitting at the boundary (monospace metrics: width = 0.5 x size per character)', () => {
  const ctx = (): FitContext & { findings: LayoutFinding[] } => ({ m: new Measurer(mono()), findings: [], slideId: 'x' });
  const base = (w: number, h: number) => ({ frame: { x: 0, y: 0, w, h }, role: 'body' as const, font: MONO, size: 10, color: '#000', lineHeight: 12 });

  it('a line exactly as wide as the box stays on one line; one more character wraps', () => {
    const m = new Measurer(mono());
    expect(setText(m, { ...base(50, 100), paragraphs: [{ text: 'aaaaa aaaa' }] }).paragraphs[0]!.lines.map((l) => l.text)).toEqual(['aaaaa aaaa']);
    expect(setText(m, { ...base(50, 100), paragraphs: [{ text: 'aaaaa aaaaa' }] }).paragraphs[0]!.lines.map((l) => l.text)).toEqual(['aaaaa', 'aaaaa']);
    // A word wider than the line is broken between characters, not hidden.
    expect(setText(m, { ...base(20, 100), paragraphs: [{ text: 'abcdefghij' }] }).paragraphs[0]!.lines.map((l) => l.text)).toEqual(['abcd', 'efgh', 'ij']);
  });

  it('the first baseline centres ascent plus descent in the pitch; whitespace collapses in both forms', () => {
    const t = setText(new Measurer(mono()), { ...base(100, 100), paragraphs: [{ text: '  a \n  b  ' }] });
    expect(t.paragraphs[0]!.text).toBe('a b');
    expect(t.paragraphs[0]!.lines[0]).toEqual({ text: 'a b', dx: 0, baseline: 9, width: 15 });
  });

  it('body text that exactly fills its region is not an overflow; 0.01 pt less is, by 0.01 pt', () => {
    // Two bullets of one line each: 12 + gap 10 + 12 = 34 pt.
    const spec = (h: number) => ({ ...base(500, h), gap: 10, paragraphs: [{ text: 'one', bullet: true }, { text: 'two', bullet: true }] });
    const touching = ctx();
    fitBody(touching, 'body', spec(34));
    expect(touching.findings).toEqual([]);
    const over = ctx();
    fitBody(over, 'body', spec(33.99));
    expect(over.findings).toEqual([{ slideId: 'x', kind: 'overflow', region: 'body', byPoints: 0.01, detail: 'body: 2 lines need 34pt of a 33.99pt region; bullet 2 is the first to cross' }]);
  });

  it('titles shrink through the steps silently, then wrap with a finding, then overflow', () => {
    const title = (w: number, h: number) => ({ frame: { x: 0, y: 0, w, h }, role: 'title' as const, font: MONO, color: '#000' });
    const steps = [28, 26, 24];
    const run = (text: string, w: number, h = 100) => { const c = ctx(); const t = fitTitle(c, title(w, h), text, steps); return { size: t.size, lines: t.paragraphs[0]!.lines.length, findings: c.findings }; };
    // 10 characters: 140 pt at 28, 130 at 26, 120 at 24.
    expect(run('abcdefghij', 140)).toEqual({ size: 28, lines: 1, findings: [] });
    expect(run('abcdefghij', 139.99)).toEqual({ size: 26, lines: 1, findings: [] });
    expect(run('abcdefghij', 120)).toEqual({ size: 24, lines: 1, findings: [] });
    expect(run('abcde fghij', 120)).toMatchObject({ size: 24, lines: 2, findings: [{ kind: 'title-wrapped', region: 'title', detail: 'title wrapped to 2 lines at 24pt' }] });
    // Two lines at 24 pt with a 1.1 pitch need 52.8 pt.
    expect(run('abcde fghij', 120, 52.8).findings.map((f) => f.kind)).toEqual(['title-wrapped']);
    expect(run('abcde fghij', 120, 52.79).findings).toEqual([expect.objectContaining({ kind: 'overflow', byPoints: 0.01 })]);
    expect(run('abcde fghij klmno', 120).findings).toEqual([expect.objectContaining({ kind: 'overflow', region: 'title' })]);
  });
});

describe('niceAxis', () => {
  it('covers the data with at most five steps and always includes zero', () => {
    expect(niceAxis([42, 57, 66])).toEqual({ min: 0, max: 80, step: 20 });
    expect(niceAxis([3, 4, 2, 5])).toEqual({ min: 0, max: 5, step: 1 });
    expect(niceAxis([-3, 7])).toEqual({ min: -5, max: 7.5, step: 2.5 });
    expect(niceAxis([0, 0])).toEqual({ min: 0, max: 1, step: 0.2 });
    expect(niceAxis([0.3, 0.7])).toEqual({ min: 0, max: 0.8, step: 0.2 });
  });
});
