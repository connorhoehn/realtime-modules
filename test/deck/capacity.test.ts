// slideCapacity agrees with what layoutDeck measures.

import type { DeckSpec, SlideLayout } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import { builtinTheme, layoutDeck, slideCapacity, CAPACITY_SAMPLE } from '../../src/deck/layout';

const { metrics } = loadBundledFonts();
const src = [{ documentId: 'doc-1', title: 'Review' }];
const deck = (slide: object): DeckSpec => ({ title: 'T', slides: [{ id: 'x', title: 'A title', sources: src, ...slide } as DeckSpec['slides'][number]] });
const words = (chars: number): string => {
  let s = '';
  while (s.length < chars) s += (s ? ' ' : '') + CAPACITY_SAMPLE;
  return s.slice(0, chars).trim();
};

describe('slideCapacity', () => {
  it.each(['product', 'plain'] as const)('bullets (%s): the reported one-line items fit and one more overflows', (name) => {
    const theme = builtinTheme(name);
    const body = slideCapacity('bullets', theme, metrics).regions[0]!;
    expect(body.region).toBe('bullet n');
    const lay = (n: number) => layoutDeck(deck({ layout: 'bullets', bullets: Array.from({ length: n }, () => 'Short point') }), theme, metrics).findings;
    expect(lay(body.items!)).toEqual([]);
    expect(lay(body.items! + 1)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'overflow', region: expect.stringMatching(/^bullet \d+$/) })]));
    expect(body.items).toBeLessThan(16);
  });

  it('characters per line: a line of 90% of that many characters of prose stays on one line', () => {
    const theme = builtinTheme('product');
    const body = slideCapacity('bullets', theme, metrics).regions[0]!;
    // At the region's base size: enough items that no row has room to grow.
    const { scenes } = layoutDeck(deck({ layout: 'bullets', bullets: Array.from({ length: body.items! }, () => words(Math.floor(body.charsPerLine * 0.9))) }), theme, metrics);
    const text = scenes[0]!.elements.find((e) => e.kind === 'text' && e.role === 'body');
    expect(text && text.kind === 'text' && text.paragraphs[0]!.lines).toHaveLength(1);
    expect(body.charsPerLine).toBeGreaterThan(50);
  });

  it('the advisory numbers match the layouts at their limits', () => {
    const theme = builtinTheme('product');
    const table = slideCapacity('table', theme, metrics).regions[0]!;
    expect(table.items).toBeGreaterThanOrEqual(6);
    const agenda = slideCapacity('agenda', theme, metrics).regions[0]!;
    expect(agenda.items).toBe(6);
    const comparison = slideCapacity('comparison', theme, metrics).regions.find((r) => r.region === 'left points')!;
    const lay = (n: number) => layoutDeck(deck({ layout: 'comparison', comparison: { left: { title: 'L', points: Array.from({ length: n }, () => 'Short point') }, right: { title: 'R', points: ['a'] }, verdict: 'v' } }), theme, metrics).findings;
    expect(lay(Math.min(5, comparison.items!))).toEqual([]);
    expect(lay(comparison.items! + 2)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'overflow', region: 'left points' })]));
  });

  it('covers every layout with at least one region, sizes from the theme', () => {
    const layouts: SlideLayout[] = ['title', 'section', 'bullets', 'two-column', 'chart', 'quote', 'image', 'key-figures', 'table', 'comparison', 'timeline', 'agenda', 'closing',
      'big-quote', 'process', 'cards', 'matrix', 'big-number', 'image-text', 'image-full', 'people', 'funnel', 'kpi'];
    const big = { ...builtinTheme('product'), typeScale: { ...builtinTheme('product').typeScale, body: { size: 24, weight: 'regular' as const } } };
    for (const l of layouts) {
      const c = slideCapacity(l, builtinTheme('product'), metrics);
      expect(c.layout).toBe(l);
      expect(c.regions.length).toBeGreaterThan(0);
      for (const r of c.regions) expect(r.lines).toBeGreaterThan(0);
    }
    expect(slideCapacity('bullets', big, metrics).regions[0]!.items).toBeLessThan(slideCapacity('bullets', builtinTheme('product'), metrics).regions[0]!.items!);
  });
});
