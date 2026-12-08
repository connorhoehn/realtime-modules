// 0.162.0: bullets slides are designed rows in every style (a numbered marker
// per row, a lead row set larger and emphasised, a colour band on the slide's
// edge), and a Sources list a few rows past one page stays on one slide in a
// denser table instead of splitting.
import { validateDeckSpec, type DeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import { DECK_STYLES, builtinTheme, layoutDeck, slideCapacity, styledTheme, type RectElement, type SceneElement, type TableElement, type TextElement } from '../../src/deck/layout';

const { metrics } = loadBundledFonts();
const theme = (style: (typeof DECK_STYLES)[number]) => styledTheme(builtinTheme('product'), style);
const spec = (input: unknown): DeckSpec => {
  const c = validateDeckSpec(input);
  if (!c.ok) throw new Error(c.errors.join('\n'));
  return c.spec;
};
const src = [{ documentId: 'doc-1', title: 'Review' }];
const bulletsDeck = (bullets: string[]) => spec({ title: 'T', slides: [{ id: 's', layout: 'bullets', title: 'Summary', bullets, sources: src }] });
const FOUR = [
  'Thirty-one items are open across the board; nine closed this sprint.',
  'Two sprints remain before the launch window.',
  'Spend is inside the envelope with a fifth in reserve.',
  'One decision is waiting on the platform team.',
];
const texts = (els: SceneElement[]) => els.filter((e): e is TextElement => e.kind === 'text');
const bulletText = (els: SceneElement[], i: number) => texts(els).find((e) => e.paragraphs[0]?.bind?.path === `bullets[${i}]` || e.bind?.path === `bullets[${i}]`)!;

describe('designed bullets', () => {
  it.each(DECK_STYLES)('%s: a marker per row, the lead larger, a coloured ground, no overflow', (style) => {
    const { scenes, findings } = layoutDeck(bulletsDeck(FOUR), theme(style), metrics);
    expect(findings.filter((f) => f.kind === 'overflow')).toEqual([]);
    const els = scenes[0]!.elements;
    const markers = texts(els).filter((e) => e.role === 'caption' && /^0\d$/.test(e.paragraphs[0]!.text));
    expect(markers.map((m) => m.paragraphs[0]!.text)).toEqual(['01', '02', '03', '04']);
    const lead = bulletText(els, 0);
    const rest = bulletText(els, 1);
    expect(lead.size).toBeGreaterThan(rest.size);
    expect(rest.size).toBeGreaterThanOrEqual(builtinTheme('product').typeScale.body.size + 1);
    // Something on the slide is coloured with the accent: a band, a filled row or the lead's bar.
    const accent = theme(style).colors.accent;
    expect(els.some((e) => e.kind === 'rect' && (e as RectElement).fill === accent)).toBe(true);
  });

  it('bold styles fill every row and put the lead on the accent; playful chips cycle the series colours', () => {
    const bold = layoutDeck(bulletsDeck(FOUR), theme('bold'), metrics).scenes[0]!.elements;
    const rows = bold.filter((e): e is RectElement => e.kind === 'rect' && e.w > 700);
    expect(rows).toHaveLength(4);
    expect(rows[0]!.fill).toBe(theme('bold').colors.accent);
    expect(new Set(rows.slice(1).map((r) => r.fill)).size).toBe(2);
    const playful = layoutDeck(bulletsDeck(FOUR), theme('playful'), metrics).scenes[0]!.elements;
    const chips = playful.filter((e) => e.kind === 'ellipse').map((e) => (e as { fill: string | null }).fill);
    expect(chips.slice(1)).toEqual(theme('playful').colors.series.slice(1, 4));
  });

  it('a long list keeps its base size and the reported capacity still fits', () => {
    const cap = slideCapacity('bullets', theme('bold'), metrics).regions[0]!;
    expect(cap.items).toBe(8);
    const { findings } = layoutDeck(bulletsDeck(Array.from({ length: 8 }, (_v, i) => `Point ${i + 1}`)), theme('editorial'), metrics);
    expect(findings).toEqual([]);
  });
});

describe('a Sources list a few rows past one page', () => {
  const nine = Array.from({ length: 9 }, (_v, i) => ({ documentId: `record:${i}`, title: `Record ${i + 1} of the status board`, documentLabel: `Initiative ledger ${i + 1}` }));
  const deck = spec({ title: 'Status', slides: nine.map((s, i) => ({ id: `s${i}`, layout: 'bullets', title: `Slide ${i + 1}`, bullets: ['One point'], sources: [s] })) });

  it.each(DECK_STYLES)('%s: nine ungrouped sources stay on one dense Sources slide, every row shown', (style) => {
    const { scenes, findings } = layoutDeck(deck, theme(style), metrics);
    const sources = scenes.filter((s) => s.id.startsWith('sources'));
    expect(sources.map((s) => s.title)).toEqual(['Sources']);
    const table = sources[0]!.elements.find((e): e is TableElement => e.kind === 'table')!;
    expect(table.rows).toHaveLength(10);
    expect(findings.filter((f) => f.slideId.startsWith('sources'))).toEqual([]);
  });

  it('eight sources keep the regular table', () => {
    const eight = spec({ ...deck, slides: deck.slides.slice(0, 8) });
    const table = layoutDeck(eight, theme('bold'), metrics).scenes.at(-1)!.elements.find((e): e is TableElement => e.kind === 'table')!;
    const dense = layoutDeck(deck, theme('bold'), metrics).scenes.at(-1)!.elements.find((e): e is TableElement => e.kind === 'table')!;
    expect(dense.fontSize).toBeLessThan(table.fontSize);
  });
});
