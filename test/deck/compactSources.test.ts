// 0.161.0: the compact Sources layout. A deck quoting ~24 messages from a few
// conversations keeps ONE Sources slide: past one page of rows, sources of the
// same conversation (`group`, else `documentId`) collapse into one row naming
// the conversation, the count and the authors. Speaker notes still list every
// source.
import JSZip from 'jszip';
import { groupDeckSources, sourcesSlideRows, validateDeckSpec, type DeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import { DECK_STYLES, builtinTheme, layoutDeck, richBodyFrame, styledTheme, type TableElement } from '../../src/deck/layout';
import { renderPptx } from '../../src/deck/renderPptx';
import { renderSlideSvg } from '../../src/deck/renderSlideSvg';
import { hidePptxNodeDetection } from './pptxTestEnv';

let restoreRelease: () => void;
beforeAll(() => { restoreRelease = hidePptxNodeDetection(); });
afterAll(() => restoreRelease());

const { metrics } = loadBundledFonts();
const theme = (style: (typeof DECK_STYLES)[number] = 'bold') => styledTheme(builtinTheme('product'), style);
const spec = (input: unknown): DeckSpec => {
  const c = validateDeckSpec(input);
  if (!c.ok) throw new Error(c.errors.join('\n'));
  return c.spec;
};

const CONVERSATIONS = ['#launch-planning', '#design-review', 'Ana and Ben'];
const AUTHORS = ['Ana', 'Ben', 'Chen', 'Dee', 'Eli'];
// 24 messages: 12 in the first conversation, 8 in the second, 4 in the third.
const MESSAGES = Array.from({ length: 24 }, (_v, i) => {
  const c = i < 12 ? 0 : i < 20 ? 1 : 2;
  return {
    documentId: `social-message:m-${i}`,
    title: `${AUTHORS[i % 5]}: “message ${i + 1} quoted in the deck”`,
    documentLabel: `${CONVERSATIONS[c]} · 8 Dec 14:${String(10 + i).padStart(2, '0')}`,
    group: CONVERSATIONS[c],
    author: AUTHORS[i % 5],
  };
});
const chatDeck = spec({
  title: 'Thread deck',
  slides: Array.from({ length: 12 }, (_v, s) => ({
    id: `s${s}`, layout: 'bullets', title: `Slide ${s + 1}`, bullets: ['A point.'], sources: MESSAGES.slice(s * 2, s * 2 + 2),
  })),
});

describe('the compact Sources layout', () => {
  it('collapses sources of one conversation into one row, first-cited order', () => {
    const groups = groupDeckSources(MESSAGES);
    expect(groups.map((g) => [g.row.title, g.row.documentLabel, g.sources.length])).toEqual([
      ['12 citations from Ana, Ben, Chen +2 more', '#launch-planning', 12],
      ['8 citations from Chen, Dee, Eli +2 more', '#design-review', 8],
      ['4 citations from Ana, Ben, Chen +1 more', 'Ana and Ben', 4],
    ]);
  });

  it('collapses by documentId when no group is sent, and leaves a lone source unchanged', () => {
    const anchors = Array.from({ length: 3 }, (_v, i) => ({ documentId: 'report:weekly', anchor: `w${i}`, title: `Week ${i}`, documentLabel: 'Weekly report' }));
    const lone = { documentId: 'initiative:p-1', title: 'Initiative one' };
    const groups = groupDeckSources([...anchors, lone]);
    expect(groups.map((g) => g.row)).toEqual([
      { documentId: 'report:weekly', title: '3 citations', documentLabel: 'Weekly report' },
      lone,
    ]);
    expect(sourcesSlideRows([...anchors, lone])).toEqual([...anchors, lone]);
  });

  for (const style of DECK_STYLES) {
    it(`${style}: 24 messages from three conversations keep one Sources slide`, () => {
      const deck = layoutDeck(chatDeck, theme(style), metrics);
      const closing = deck.scenes.slice(chatDeck.slides.length);
      expect(closing.map((s) => [s.id, s.title])).toEqual([['sources', 'Sources']]);
      const table = closing[0]!.elements.find((e): e is TableElement => e.kind === 'table')!;
      expect(table.rows.slice(1).map((r) => [r.cells[0]!.text, r.cells[1]!.text])).toEqual([
        ['12 citations from Ana, Ben, Chen +2 more', '#launch-planning'],
        ['8 citations from Chen, Dee, Eli +2 more', '#design-review'],
        ['4 citations from Ana, Ben, Chen +1 more', 'Ana and Ben'],
      ]);
      const body = richBodyFrame(theme(style));
      expect(table.y + table.h).toBeLessThanOrEqual(body.y + body.h + 0.01);
      // The notes still name every message.
      const notes = closing[0]!.notes;
      expect(notes.split('\n').length - 1).toBe(24);
      for (const m of MESSAGES) expect(notes).toContain(m.documentId);
      expect(deck.findings.filter((f) => f.slideId.startsWith('sources'))).toEqual([]);
    });
  }

  it('renders the compact rows on the SVG Sources slide', () => {
    const svg = renderSlideSvg(chatDeck, chatDeck.slides.length);
    expect(svg).toContain('12 citations from Ana, Ben, Chen +2 more — #launch-planning');
    expect(svg).not.toContain('social-message:m-5');
  });

  it('renders the compact rows in the .pptx and keeps every source in its notes', async () => {
    const zip = await JSZip.loadAsync(await renderPptx(chatDeck));
    const n = chatDeck.slides.length + 1;
    const slide = await zip.file(`ppt/slides/slide${n}.xml`)!.async('string');
    expect(slide).toContain('12 citations from Ana, Ben, Chen +2 more — #launch-planning');
    expect(slide).not.toContain('social-message:m-5');
    const notesName = Object.keys(zip.files).filter((f) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(f))
      .find((f) => f.endsWith(`notesSlide${n}.xml`))!;
    const notes = await zip.file(notesName)!.async('string');
    for (const m of MESSAGES) expect(notes).toContain(m.documentId);
  });

  it('validates group and author: kept, trimmed, optional', () => {
    const one = (source: Record<string, unknown>) => validateDeckSpec({ title: 'T', slides: [{ id: 'a', layout: 'bullets', title: 'A', bullets: ['x'], sources: [source] }] });
    const ok = one({ documentId: 'd', title: 'T', group: ` ${'G'.repeat(200)}`, author: 'A'.repeat(100) });
    expect(ok.ok && ok.spec.slides[0]!.sources[0]).toEqual({ documentId: 'd', title: 'T', group: 'G'.repeat(160), author: 'A'.repeat(80) });
    const none = one({ documentId: 'd', title: 'T' });
    expect(none.ok && none.spec.slides[0]!.sources[0]).toEqual({ documentId: 'd', title: 'T' });
  });
});
