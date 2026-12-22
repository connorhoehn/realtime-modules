// A deck that carries its own Sources slide (id `sources`): no two scenes share
// an id, and with `sourcesPages: 'unless-own'` the generated pages are left out
// once that slide names every source the other slides cite (agent-portal D-18).
import { validateDeckSpec, type DeckSource, type DeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import { builtinTheme, layoutDeck, type DeckLayout, type LayoutOptions } from '../../src/deck/layout';
import { renderDeckPreview } from '../../src/deck/preview';
import { sourcesPageIds } from '../../src/deck/theme';

const { metrics } = loadBundledFonts();
const src = (title: string, documentId = title): DeckSource => ({ documentId, title });
const slide = (id: string, ...sources: DeckSource[]) => ({ id, layout: 'bullets', title: `Slide ${id}`, bullets: ['One point'], sources });
const own = (bullets: string[], extra: object = {}) => ({ id: 'sources', layout: 'bullets', title: 'Sources', bullets, sources: [src('Budget')], ...extra });
const deck = (...slides: unknown[]): DeckSpec => {
  const c = validateDeckSpec({ title: 'Review', slides });
  if (!c.ok) throw new Error(c.errors.join('\n'));
  return c.spec;
};
const lay = (spec: DeckSpec, options?: LayoutOptions): DeckLayout => layoutDeck(spec, builtinTheme('product'), metrics, options);
const ids = (l: DeckLayout) => l.scenes.map((s) => s.id);
const pageNumbers = (l: DeckLayout) => l.scenes.map((s) => {
  const footer = s.elements.find((e) => e.kind === 'text' && e.role === 'footer');
  return footer?.kind === 'text' ? /\d+ \/ \d+$/.exec(footer.paragraphs[0]!.text)?.[0] : undefined;
});
const UNLESS_OWN: LayoutOptions = { sourcesPages: 'unless-own' };

const complete = deck(slide('a', src('Budget')), slide('b', src('Roadmap')), own(['Budget — slide 1', 'Roadmap — slide 2']));

describe('a deck with its own Sources slide', () => {
  it('keeps the generated page by default, under an id no slide has', () => {
    const l = lay(complete);
    expect(ids(l)).toEqual(['a', 'b', 'sources', 'sources-1']);
    expect(pageNumbers(l)).toEqual(['1 / 4', '2 / 4', '3 / 4', '4 / 4']);
  });

  it('unless-own: draws the deck alone, with page numbers that count its slides', () => {
    const l = lay(complete, UNLESS_OWN);
    expect(ids(l)).toEqual(['a', 'b', 'sources']);
    expect(pageNumbers(l)).toEqual(['1 / 3', '2 / 3', '3 / 3']);
  });

  it('unless-own: the own slide may sit anywhere and name sources in its notes', () => {
    const l = lay(deck(slide('a', src('Budget')), own(['Budget'], { notes: 'Also Roadmap (v2).' }), slide('b', src('Roadmap'))), UNLESS_OWN);
    expect(ids(l)).toEqual(['a', 'sources', 'b']);
  });

  it('unless-own: a source it does not name brings the pages back', () => {
    const l = lay(deck(...complete.slides, slide('c', src('Hiring plan'))), UNLESS_OWN);
    expect(ids(l)).toEqual(['a', 'b', 'sources', 'c', 'sources-1']);
    expect(pageNumbers(l)).toEqual(['1 / 5', '2 / 5', '3 / 5', '4 / 5', '5 / 5']);
  });

  it('a source is not named by a longer name that contains it, nor by the slide\'s own `sources` field', () => {
    const cites = [slide('a', src('Q3')), slide('b', src('Q3 review'))];
    expect(ids(lay(deck(...cites, own(['Q3 review'])), UNLESS_OWN))).toContain('sources-1');
    expect(ids(lay(deck(...cites, own(['Q3 review', 'Q3'])), UNLESS_OWN))).not.toContain('sources-1');
    expect(ids(lay(deck(slide('a', src('Q3')), own(['Q30 forecast'])), UNLESS_OWN))).toContain('sources-1');
    expect(ids(lay(deck(slide('a', src('Budget')), own(['See the notes'])), UNLESS_OWN))).toContain('sources-1');
  });

  it('a long title is named by its first 120 characters, and pattern characters in a title are plain text', () => {
    const long = `${'Quarterly planning record '.repeat(6)}end`;
    expect(ids(lay(deck(slide('a', src(long)), own([`${long.slice(0, 125)}…`])), UNLESS_OWN))).toEqual(['a', 'sources']);
    expect(ids(lay(deck(slide('a', src('Costs (v1.0) [draft]')), own(['Costs (v1.0) [draft] — slide 1'])), UNLESS_OWN))).toEqual(['a', 'sources']);
  });

  it('optionalSource: a source the slide need not name', () => {
    const d = deck(...complete.slides, slide('c', src('Placeholder', 'example:1')));
    expect(ids(lay(d, { ...UNLESS_OWN, optionalSource: (s) => s.documentId.startsWith('example:') }))).toEqual(['a', 'b', 'sources', 'c']);
  });
});

it('a deck without its own Sources slide is laid out the same with the option', () => {
  const d = deck(slide('a', src('Budget')), slide('b', src('Roadmap')));
  expect(ids(lay(d))).toEqual(['a', 'b', 'sources']);
  expect(lay(d, UNLESS_OWN)).toEqual(lay(d));
});

it('page ids: unchanged when free, the lowest free number when taken', () => {
  expect(sourcesPageIds(['a'], 3)).toEqual(['sources', 'sources-2', 'sources-3']);
  expect(sourcesPageIds(['sources'], 2)).toEqual(['sources-1', 'sources-2']);
  expect(sourcesPageIds(['sources', 'sources-1', 'sources-2'], 2)).toEqual(['sources-3', 'sources-4']);
});

it('the older preview repeats no id either', () => {
  expect(renderDeckPreview(complete).slides.map((s) => s.id)).toEqual(['a', 'b', 'sources', 'sources-1']);
});
