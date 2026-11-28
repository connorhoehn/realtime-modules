// The 0.155.0 polish: paginated Sources slides with document labels, agenda
// entries in plain text, decorations inside the stage, fitted line axes, and
// cards and figure tiles whose content sits together.
import { validateDeckSpec, type DeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import {
  CORNER_BLEEDS, DECK_STYLES, GRAPHIC_NAMES, STAGE_HEIGHT, STAGE_WIDTH, axisIncludesZero, builtinTheme, defaultPlacement, editableRegions,
  layoutDeck, niceAxis, placeDecoration, richBodyFrame, styledTheme, type PathElement, type Scene, type SceneElement, type TableElement, type TextElement,
} from '../../src/deck/layout';
import { galleryDeck } from './fixtures/galleryDeck';

const { metrics } = loadBundledFonts();
const theme = (style: (typeof DECK_STYLES)[number] = 'bold') => styledTheme(builtinTheme('product'), style);
const spec = (input: unknown): DeckSpec => {
  const c = validateDeckSpec(input);
  if (!c.ok) throw new Error(c.errors.join('\n'));
  return c.spec;
};
const texts = (scene: Scene): TextElement[] => scene.elements.filter((e): e is TextElement => e.kind === 'text');
const textOf = (scene: Scene, s: string): TextElement => texts(scene).find((e) => e.paragraphs.some((p) => p.text === s))!;

// 20 slides, each citing its own document; every third carries a human label.
const SOURCES = Array.from({ length: 20 }, (_v, i) => ({
  documentId: i % 2 ? `initiative:p-project-${i}` : 'report:jobs-by-status',
  ...(i % 2 ? {} : { anchor: `week-${i}` }),
  title: `Evidence ${i + 1}: a citation title long enough to be realistic`,
  ...(i % 3 === 0 ? { documentLabel: `Project ${i} initiative` } : {}),
}));
const manySources = spec({
  title: 'Sources probe',
  slides: SOURCES.map((s, i) => ({ id: `s${i}`, layout: 'bullets', title: `Slide ${i + 1}`, bullets: ['A point.'], sources: [s] })),
});

describe('the Sources slide paginates', () => {
  for (const style of DECK_STYLES) {
    it(`${style}: splits into numbered pages that each fit the body`, () => {
      const deck = layoutDeck(manySources, theme(style), metrics);
      const pages = deck.scenes.slice(manySources.slides.length);
      expect(pages.length).toBeGreaterThan(1);
      expect(pages.map((p) => p.id)).toEqual(pages.map((_p, i) => (i === 0 ? 'sources' : `sources-${i + 1}`)));
      expect(pages.map((p) => p.title)).toEqual(pages.map((_p, i) => `Sources (${i + 1} of ${pages.length})`));
      const body = richBodyFrame(theme(style));
      const cited: string[] = [];
      for (const page of pages) {
        const table = page.elements.find((e): e is TableElement => e.kind === 'table')!;
        expect(table.y + table.h).toBeLessThanOrEqual(body.y + body.h + 0.01);
        cited.push(...table.rows.slice(1).map((r) => r.cells[0]!.text));
        // The generated pages paint no spec field: no bindings, no regions.
        expect(page.elements.some((e) => (e as SceneElement & { bind?: unknown }).bind)).toBe(false);
        expect(editableRegions(page)).toEqual([]);
        expect(page.notes.split('\n').length - 1).toBe(table.rows.length - 1);
      }
      expect(cited).toEqual(SOURCES.map((s) => s.title));
      expect(deck.findings.filter((f) => f.slideId.startsWith('sources'))).toEqual([]);
      const foot = texts(pages[pages.length - 1]!).find((e) => e.role === 'footer')!;
      expect(foot.paragraphs[0]!.text).toContain(`${deck.scenes.length} / ${deck.scenes.length}`);
    });
  }

  it('keeps one plain "Sources" slide when the rows fit', () => {
    const deck = layoutDeck(galleryDeck, theme(), metrics);
    expect(deck.scenes.filter((s) => s.id.startsWith('sources')).map((s) => [s.id, s.title])).toEqual([['sources', 'Sources']]);
  });

  it('shows a document label where the host sends one, and the raw reference de-emphasised otherwise', () => {
    const deck = layoutDeck(manySources, theme(), metrics);
    const rows = deck.scenes.filter((s) => s.id.startsWith('sources'))
      .flatMap((p) => p.elements.find((e): e is TableElement => e.kind === 'table')!.rows.slice(1));
    expect(rows[0]!.cells[1]).toMatchObject({ text: 'Project 0 initiative', style: 'regular' });
    expect(rows[1]!.cells[1]).toMatchObject({ text: 'initiative:p-project-1', style: 'italic' });
    expect(rows[2]!.cells[1]).toMatchObject({ text: 'report:jobs-by-status#week-2', style: 'italic' });
    expect(deck.scenes.find((s) => s.id === 'sources')!.notes).toContain('Project 0 initiative (report:jobs-by-status#week-0)');
  });

  it('validates documentLabel: kept, trimmed to 160 characters, optional', () => {
    const one = (source: object) => validateDeckSpec({ title: 'T', slides: [{ id: 'a', layout: 'bullets', title: 'A', bullets: ['x'], sources: [source] }] });
    const ok = one({ documentId: 'd', title: 'T', documentLabel: `  ${'L'.repeat(200)} ` });
    expect(ok.ok && ok.spec.slides[0]!.sources[0]!.documentLabel).toBe('L'.repeat(160));
    const none = one({ documentId: 'd', title: 'T' });
    expect(none.ok && 'documentLabel' in none.spec.slides[0]!.sources[0]!).toBe(false);
    expect(one({ documentId: 'd', title: 'T', label: 'x' }).ok).toBe(false);
  });
});

describe('agenda entries stay plain', () => {
  const deck = spec({
    title: 'Runs', slides: [
      { id: 'agenda', layout: 'agenda', title: 'Agenda', agenda: { items: ['What we delivered', 'What comes next'] }, sources: [{ documentId: 'd', title: 'D' }] },
      { id: 'delivered', layout: 'bullets', title: [{ text: 'What we ' }, { text: 'delivered', emphasis: 'underline' }], bullets: [[{ text: 'Shipped ' }, { text: 'on time', emphasis: 'bold' }]], sources: [{ documentId: 'd', title: 'D' }] },
    ],
  });
  const styled = (e: TextElement) => e.paragraphs.some((p) => p.lines.some((l) => l.segments?.some((s) => s.underline || s.bold || s.color || s.highlight)));

  for (const style of DECK_STYLES) {
    it(`${style}: the agenda names a styled title without its emphasis; the slide keeps it`, () => {
      const [agenda, slide] = layoutDeck(deck, theme(style), metrics).scenes;
      expect(styled(textOf(agenda!, 'What we delivered'))).toBe(false);
      expect(textOf(slide!, 'What we delivered').paragraphs[0]!.lines.some((l) => l.segments?.some((s) => s.underline))).toBe(true);
      expect(styled(textOf(slide!, 'Shipped on time'))).toBe(true);
    });
  }
});

describe('decorations stay inside the stage', () => {
  const inside = (e: SceneElement): boolean => {
    if (e.kind !== 'path') return true;
    return e.x >= -0.01 && e.y >= -0.01 && e.x + e.w <= STAGE_WIDTH + 0.01 && e.y + e.h <= STAGE_HEIGHT + 0.01;
  };
  const graphicOf = (e: SceneElement): string | undefined => (e.kind === 'path' ? e.graphic : undefined);

  it('every corner graphic but the deliberate bleeds sits inside the slide', () => {
    const colors = builtinTheme('product').colors;
    for (const name of GRAPHIC_NAMES) {
      if (defaultPlacement(name) !== 'corner') continue;
      const elements: SceneElement[] = [];
      placeDecoration({ elements, background: colors.background, colors, margin: 56, decoration: { graphic: name, placement: 'corner' } });
      expect(elements.length).toBeGreaterThan(0);
      if (CORNER_BLEEDS.has(name)) continue;
      expect([name, elements.every(inside)]).toEqual([name, true]);
    }
  });

  for (const style of DECK_STYLES) {
    it(`${style}: the gallery's decorations are inside the stage unless they bleed on purpose`, () => {
      for (const scene of layoutDeck(galleryDeck, theme(style), metrics).scenes) {
        for (const e of scene.elements) {
          const g = graphicOf(e);
          if (!g || CORNER_BLEEDS.has(g as never) || e.kind !== 'path' || (e.x <= 0 && e.w >= STAGE_WIDTH - 1)) continue;
          expect([scene.id, g, inside(e)]).toEqual([scene.id, g, true]);
        }
      }
    });
  }
});

describe('line charts fit their axis', () => {
  it('bars always start at zero; a clustered line does not; a line crossing zero does', () => {
    expect(axisIncludesZero('bar', [104, 106, 109])).toBe(true);
    expect(axisIncludesZero('line', [104, 106, 109])).toBe(false);
    expect(axisIncludesZero('line', [-109, -104])).toBe(false);
    expect(axisIncludesZero('line', [10, 80])).toBe(true);
    expect(axisIncludesZero('line', [-5, 20])).toBe(true);
    expect(niceAxis([104, 109])).toEqual({ min: 0, max: 125, step: 25 });
    expect(niceAxis([101.5, 111.5], { zero: false })).toEqual({ min: 100, max: 115, step: 5 });
  });

  it('lays a QBR line out on a fitted axis with a margin, and its bars on zero', () => {
    const chart = (kind: 'line' | 'bar') => {
      const d = spec({ title: 'QBR', slides: [{ id: 'c', layout: 'chart', title: 'Net revenue retention', chart: { kind, labels: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: 'NRR', values: [104, 106, 105, 109] }] }, sources: [{ documentId: 'd', title: 'D' }] }] });
      const el = layoutDeck(d, theme(), metrics).scenes[0]!.elements.find((e) => e.kind === 'chart');
      return el && el.kind === 'chart' ? el.axis : null;
    };
    expect(chart('line')).toEqual({ min: 100, max: 115, step: 5 });
    expect(chart('bar')!.min).toBe(0);
  });
});

describe('card and figure content sits together', () => {
  for (const style of DECK_STYLES) {
    it(`${style}: a figure's label sits under its number, a card's title under its icon`, () => {
      const scenes = layoutDeck(galleryDeck, theme(style), metrics).scenes;
      const figures = scenes.find((s) => s.id === 'figures')!;
      for (const fig of galleryDeck.slides.find((s) => s.id === 'figures')!.figures!) {
        const value = textOf(figures, fig.value);
        const label = textOf(figures, fig.label);
        expect(label.y - (value.y + value.size * 1.1)).toBeLessThan(32);
      }
      const cards = scenes.find((s) => s.id === 'cards')!;
      for (const item of galleryDeck.slides.find((s) => s.id === 'cards')!.items!) {
        const title = textOf(cards, item.title);
        const icon = cards.elements.find((e): e is PathElement => e.kind === 'path' && e.icon === item.icon && Math.abs(e.x - title.x) < 40)!;
        expect(title.y - (icon.y + icon.h)).toBeLessThan(40);
      }
    });
  }
});
