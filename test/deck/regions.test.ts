// Editable regions: every layout binds what it paints, the regions read in a
// stable order, and the path helpers read and write the same fields.
import { plainText, type DeckSlide, type SlideLayout } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import {
  DECK_STYLES, EDITABLE_PATHS, builtinTheme, editableRegions, getAtPath, isEditablePath, layoutDeck, normalizeText, setAtPath, setInDeck,
  styledTheme, type EditableRegion, type Scene, type SceneElement,
} from '../../src/deck/layout';
import { galleryDeck } from './fixtures/galleryDeck';

const { metrics } = loadBundledFonts();
const LAYOUTS = Object.keys(EDITABLE_PATHS) as SlideLayout[];
const layouts = Object.fromEntries(DECK_STYLES.map((style) => [style, layoutDeck(galleryDeck, styledTheme(builtinTheme('product'), style), metrics)]));
const slideOf = (scene: Scene): DeckSlide => galleryDeck.slides.find((s) => s.id === scene.id)!;
const regionsOf = (scene: Scene, pad = 0) => editableRegions(scene, { slide: slideOf(scene), spec: galleryDeck, pad });
const fold = (s: string) => normalizeText(s).toLowerCase();

/** Painted labels no spec field holds: row markers, step and section labels, initials. */
const GENERATED = /^(\d+|0\d|step \d+|the takeaway|next steps|what it means|[A-Z]{1,2})$/i;

const painted = (scene: Scene, path: string): string[] => {
  const out: string[] = [];
  const visit = (e: SceneElement) => {
    if (e.kind !== 'text') return;
    if (e.bind?.path === path) out.push(e.paragraphs.map((p) => p.text).join(' '));
    for (const p of e.paragraphs) if (p.bind?.path === path) out.push(p.text);
  };
  scene.elements.forEach(visit);
  return out;
};

describe('editable regions', () => {
  it('the gallery deck covers all 23 layouts', () => {
    expect(new Set(galleryDeck.slides.map((s) => s.layout))).toEqual(new Set(LAYOUTS));
    expect(LAYOUTS).toHaveLength(23);
  });

  describe.each(DECK_STYLES)('%s style', (style) => {
    const scenes = layouts[style]!.scenes.filter((s) => galleryDeck.slides.some((d) => d.id === s.id));

    it.each(galleryDeck.slides.map((s) => [s.layout, s.id]))('%s: every bound path is a field the layout paints and resolves to the painted value', (_layout, id) => {
      const scene = scenes.find((s) => s.id === id)!;
      const slide = slideOf(scene);
      const regions = regionsOf(scene);
      expect(regions.length).toBeGreaterThan(0);
      // A big quote paints its title only as the eyebrow, and not at all in the bold styles.
      if (slide.layout !== 'big-quote') expect(regions.map((r) => r.path)).toContain('title');
      for (const r of regions) {
        expect([r.path, isEditablePath(slide.layout, r.path)]).toEqual([r.path, true]);
        if (r.kind === 'text' || r.kind === 'runs' || r.kind === 'figure') {
          const v = getAtPath(slide, r.path, galleryDeck);
          const text = plainText(v as never);
          expect([r.path, text.length > 0]).toEqual([r.path, true]);
          if (!r.path.startsWith('table.')) for (const p of painted(scene, r.path)) expect([r.path, fold(p).includes(fold(text))]).toEqual([r.path, true]);
        }
        if (r.kind === 'chart') expect(getAtPath(slide, 'chart')).toBe(slide.chart);
        expect(r.box.x).toBeGreaterThanOrEqual(0);
        expect(r.box.y + r.box.h).toBeLessThanOrEqual(540);
      }
    });

    it.each(galleryDeck.slides.map((s) => [s.layout, s.id]))('%s: every painted spec text is bound', (_layout, id) => {
      const scene = scenes.find((s) => s.id === id)!;
      const loose = scene.elements.filter((e) => e.kind === 'text' && e.role !== 'footer' && !e.bind && !e.paragraphs.every((p) => p.bind))
        .map((e) => (e.kind === 'text' ? e.paragraphs.map((p) => p.text).join(' ') : ''))
        .filter((t) => !GENERATED.test(t.trim()));
      expect(loose).toEqual([]);
    });

    it.each(galleryDeck.slides.map((s) => [s.layout, s.id]))('%s: regions within a card do not overlap unless nested, and the order is stable', (_layout, id) => {
      const scene = scenes.find((s) => s.id === id)!;
      const regions = regionsOf(scene).filter((r) => r.kind !== 'graphic' && r.kind !== 'image');
      const group = (p: string) => /^comparison\.(left|right)/.exec(p)?.[0] ?? (p.includes(']') ? p.slice(0, p.indexOf(']') + 1) : p);
      const clash: string[] = [];
      for (const [i, a] of regions.entries()) for (const b of regions.slice(i + 1)) {
        if (group(a.path) !== group(b.path)) continue;
        const [A, B] = [a.box, b.box];
        const ix = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
        const iy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
        const nested = (o: typeof A, n: typeof A) => n.x >= o.x && n.y >= o.y && n.x + n.w <= o.x + o.w && n.y + n.h <= o.y + o.h;
        if (ix > 0.5 && iy > 0.5 && !nested(A, B) && !nested(B, A)) clash.push(`${a.path} x ${b.path}`);
      }
      expect(clash).toEqual([]);
      expect(regionsOf(scene).map((r) => r.path)).toEqual(regions.length ? regionsOf(scene).map((r) => r.path) : []);
      const again = layoutDeck(galleryDeck, styledTheme(builtinTheme('product'), style), metrics).scenes.find((s) => s.id === id)!;
      expect(regionsOf(again)).toEqual(regionsOf(scene));
    });
  });

  it('reads top to bottom, then left to right, a card at a time', () => {
    const scenes = layouts.bold!.scenes;
    const order = (layout: SlideLayout) => regionsOf(scenes.find((s) => slideOf(s)?.layout === layout)!).map((r) => r.path);
    const cards = order('cards').filter((p) => p.startsWith('items'));
    expect(cards.indexOf('items[0].text')).toBeLessThan(cards.indexOf('items[1].title'));
    expect(cards.indexOf('items[0].title')).toBeLessThan(cards.indexOf('items[0].text'));
    const two = order('two-column');
    expect(two.indexOf('title')).toBeLessThan(two.indexOf('columns[0][0]'));
    expect(two.findIndex((p) => p.startsWith('columns[1]'))).toBeGreaterThan(two.lastIndexOf(two.filter((p) => p.startsWith('columns[0]')).pop()!));
    const m = order('matrix').filter((p) => p.startsWith('matrix.quadrants'));
    expect(m.map((p) => p.slice(0, 19))).toEqual([...m.map((p) => p.slice(0, 19))].sort());
  });

  it('merges a field painted as several elements into one box, padded for hit-testing', () => {
    const scene = layouts.bold!.scenes.find((s) => slideOf(s)?.layout === 'cards')!;
    const icon = scene.elements.filter((e) => e.bind?.path === 'items[0].icon');
    expect(icon.length).toBeGreaterThan(1);
    const tight = editableRegions(scene, { pad: 0 }).find((r) => r.path === 'items[0].icon')!;
    const padded = editableRegions(scene).find((r) => r.path === 'items[0].icon')!;
    expect(padded.box).toEqual({ x: tight.box.x - 4, y: tight.box.y - 4, w: tight.box.w + 8, h: tight.box.h + 8 });
    expect(editableRegions(scene).filter((r) => r.path === 'items[0].icon')).toHaveLength(1);
  });

  it('gives tables a region per cell and the Sources slide none', () => {
    const scenes = layouts.bold!.scenes;
    const table = scenes.find((s) => slideOf(s)?.layout === 'table')!;
    const slide = slideOf(table);
    const cells = regionsOf(table).filter((r) => r.path.startsWith('table.'));
    expect(cells).toHaveLength(slide.table!.header.length * (slide.table!.rows.length + 1));
    expect(cells.find((r) => r.path === 'table.rows[0][1]')!.value).toBe(slide.table!.rows[0]![1]);
    expect(editableRegions(scenes[scenes.length - 1]!)).toEqual([]);
  });

  it('without the slide, values are the painted text', () => {
    const scene = layouts.bold!.scenes.find((s) => slideOf(s)?.layout === 'bullets')!;
    const r = editableRegions(scene).find((x) => x.path === 'bullets[0]')!;
    expect(r.value).toBe(normalizeText(plainText(slideOf(scene).bullets![0]!)));
  });

  it('text regions carry the painted text style; other kinds carry none', () => {
    for (const style of DECK_STYLES) {
      for (const scene of layouts[style]!.scenes.filter((s) => slideOf(s))) {
        for (const r of regionsOf(scene)) {
          const textual = r.kind === 'text' || r.kind === 'runs' || r.kind === 'figure';
          if (!textual) { expect(r.text).toBeUndefined(); continue; }
          expect(r.text).toBeDefined();
          expect(r.text!.fontSize).toBeGreaterThan(4);
          expect(r.text!.lineHeight).toBeGreaterThanOrEqual(r.text!.fontSize * 0.9);
          expect([400, 700]).toContain(r.text!.fontWeight);
          expect(r.text!.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
          expect(['Carlito', 'Liberation Sans', 'Gelasio']).toContain(r.text!.fontFamily);
        }
      }
    }
  });

  it('the title region style is the title element\'s', () => {
    const scene = layouts.bold!.scenes.find((s) => slideOf(s)?.layout === 'bullets')!;
    const el = scene.elements.find((e) => e.kind === 'text' && e.bind?.path === 'title') as Extract<SceneElement, { kind: 'text' }>;
    const r = regionsOf(scene).find((x) => x.path === 'title')!;
    expect(r.text).toMatchObject({ fontFamily: el.font.embedded, officeFamily: el.font.office, fontSize: el.size, color: el.color, align: el.align, lineHeight: el.lineHeight });
    expect(r.text!.fontWeight).toBe(el.style === 'bold' ? 700 : 400);
  });

  it('marks capitalised fields uppercase while the value keeps its case', () => {
    const timeline = layouts.bold!.scenes.find((s) => slideOf(s)?.layout === 'timeline')!;
    const date = regionsOf(timeline).find((r) => r.path === 'timeline[0].date')!;
    expect(date.value).toBe('Oct');
    expect(date.text!.uppercase).toBe(true);
    const eyebrow = regionsOf(timeline).find((r) => r.path === 'eyebrow')!;
    expect(eyebrow.text!.uppercase).toBe(true);
    expect(eyebrow.text!.letterSpacing).toBeGreaterThan(0);
    expect(regionsOf(timeline).find((r) => r.path === 'title')!.text!.uppercase).toBeUndefined();
  });

  it('gives the colour behind the text: the slide background, or a card fill', () => {
    const bullets = layouts.minimal!.scenes.find((s) => slideOf(s)?.layout === 'bullets')!;
    expect(regionsOf(bullets).find((r) => r.path === 'title')!.text!.background).toBe(bullets.background);
    for (const style of DECK_STYLES) {
      for (const scene of layouts[style]!.scenes.filter((s) => slideOf(s))) {
        for (const r of regionsOf(scene)) if (r.text?.background) expect(r.text.background).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it('table cells carry the cell style', () => {
    const table = layouts.bold!.scenes.find((s) => slideOf(s)?.layout === 'table')!;
    const head = regionsOf(table).find((r) => r.path === 'table.header[0]')!;
    expect(head.text).toBeDefined();
    expect(head.text!.align).toBe('left');
  });

  it('snapshot: the gallery deck regions (bold)', () => {
    const snap: Record<string, Array<Pick<EditableRegion, 'path' | 'kind' | 'box'>>> = {};
    for (const scene of layouts.bold!.scenes) snap[`${scene.id} ${slideOf(scene)?.layout ?? 'sources'}`] = editableRegions(scene).map(({ path, kind, box }) => ({ path, kind, box }));
    expect(snap).toMatchSnapshot();
  });
});

describe('path helpers', () => {
  const slide = galleryDeck.slides.find((s) => s.layout === 'cards')!;
  it('reads and writes the same field without touching the original', () => {
    expect(getAtPath(slide, 'items[1].title')).toBe(slide.items![1]!.title);
    const next = setAtPath(slide, 'items[1].title', 'Renamed');
    expect(getAtPath(next, 'items[1].title')).toBe('Renamed');
    expect(slide.items![1]!.title).not.toBe('Renamed');
    expect(next.items![0]).toBe(slide.items![0]);
    expect(getAtPath(setAtPath(slide, 'items[0].icon', 'rocket'), 'items[0].icon')).toBe('rocket');
    expect(getAtPath(setAtPath(slide, 'items[0].icon', undefined), 'items[0].icon')).toBeUndefined();
    expect(getAtPath(setAtPath(slide, 'title', [{ text: 'Run', emphasis: 'accent' }]), 'title')).toEqual([{ text: 'Run', emphasis: 'accent' }]);
  });
  it('validates paths against the layout and values against the kind', () => {
    expect(() => setAtPath(slide, 'figures[0].value', '1')).toThrow('not a field the cards layout paints');
    expect(() => setAtPath(slide, 'notes', 'x')).toThrow('not a field');
    expect(() => setAtPath(slide, 'items[1]..title', 'x')).toThrow('not a slide path');
    expect(() => setAtPath(slide, 'items[0].icon', 'not-an-icon')).toThrow('icon name');
    expect(() => setAtPath(slide, 'items[0].title', 3)).toThrow('a string');
    expect(() => setAtPath(slide, 'items[9].title', 'x')).toThrow('past the end');
    expect(() => setAtPath(slide, 'deck.subtitle', 'x')).toThrow('setInDeck');
    expect(isEditablePath('table', 'table.rows[3][1]')).toBe(true);
    expect(isEditablePath('table', 'table.rows[03][1]')).toBe(false);
  });
  it('setInDeck sets the deck subtitle and slide fields', () => {
    const next = setInDeck(galleryDeck, slide.id, 'items[0].text', 'New text');
    expect(getAtPath(next.slides.find((s) => s.id === slide.id)!, 'items[0].text')).toBe('New text');
    expect(setInDeck(galleryDeck, slide.id, 'deck.subtitle', 'Sub').subtitle).toBe('Sub');
  });
});
