// The graphics library, slide decorations and the style presets.

import JSZip from 'jszip';
import { validateDeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import {
  DECK_STYLES, DECK_STYLE_PRESETS, GRAPHICS_CATALOGUE, GRAPHIC_CATEGORIES, GRAPHIC_NAMES, builtinTheme, decorationOf, graphicElements,
  layoutDeck, styleComposition, styledTheme, validateDeckTheme, type TextElement,
} from '../../src/deck/layout';
import { paintPptx } from '../../src/deck/paint-pptx';
import { paintSvg } from '../../src/deck/paint-svg';
import { galleryDeck } from './fixtures/galleryDeck';
import { hidePptxNodeDetection } from './pptxTestEnv';

const { metrics } = loadBundledFonts();
const theme = builtinTheme('product');
const src = [{ documentId: 'doc-1', title: 'Doc' }];

describe('the graphics library', () => {
  it('has shapes, patterns, dividers, badges, arrows and the eight spot illustrations, each catalogued', () => {
    expect(GRAPHICS_CATALOGUE.map((g) => g.name)).toEqual(GRAPHIC_NAMES);
    for (const c of GRAPHIC_CATEGORIES) expect(GRAPHICS_CATALOGUE.some((g) => g.category === c)).toBe(true);
    const spots = GRAPHICS_CATALOGUE.filter((g) => g.category === 'illustration').map((g) => g.name).sort();
    expect(spots).toEqual(['globe', 'growth', 'idea', 'rocket', 'security', 'target', 'team', 'timeline']);
    for (const g of GRAPHICS_CATALOGUE) expect(g.keywords.length).toBeGreaterThan(0);
  });

  it('every graphic draws inside its frame in hex colours', () => {
    const frame = { x: 100, y: 50, w: 200, h: 120 };
    for (const name of GRAPHIC_NAMES) {
      const els = graphicElements(name, frame, theme.colors);
      expect(els.length).toBeGreaterThan(0);
      for (const e of els) {
        expect(e.graphic).toBe(name);
        for (const c of e.commands) if (c.op !== 'Z') {
          expect(c.x).toBeGreaterThanOrEqual(frame.x - 1); expect(c.x).toBeLessThanOrEqual(frame.x + frame.w + 1);
          expect(c.y).toBeGreaterThanOrEqual(frame.y - 1); expect(c.y).toBeLessThanOrEqual(frame.y + frame.h + 1);
        }
        const color = e.fill ?? e.stroke!.color;
        expect(color).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
  });

  it('tints toward white on a dark field', () => {
    const [p] = graphicElements('blob', { x: 0, y: 0, w: 100, h: 100 }, theme.colors, { on: theme.colors.accent });
    expect(p!.fill).not.toBe(theme.colors.accent);
  });
});

describe('decorations', () => {
  const deck = (decoration: unknown): unknown => ({ title: 'T', slides: [{ id: 's1', layout: 'bullets', title: 'A short title', bullets: ['x'], sources: src, decoration }] });

  it('validates a graphic and a placement, or none', () => {
    expect(validateDeckSpec(deck({ graphic: 'rocket', placement: 'title' })).ok).toBe(true);
    expect(validateDeckSpec(deck('none')).ok).toBe(true);
    const bad = validateDeckSpec(deck({ graphic: 'unicorn' }));
    expect(bad.ok ? '' : bad.errors.join()).toMatch(/unknown graphic 'unicorn'/);
    const badPlace = validateDeckSpec(deck({ graphic: 'blob', placement: 'left' }));
    expect(badPlace.ok ? '' : badPlace.errors.join()).toMatch(/placement: must be one of/);
  });

  it('a slide names its own, none, or takes its style motif; photo layouts get none by default', () => {
    const motif = DECK_STYLE_PRESETS.playful.motif;
    expect(decorationOf({ layout: 'bullets' }, motif)).toEqual(motif.content);
    expect(decorationOf({ layout: 'title' }, motif)).toEqual(motif.cover);
    expect(decorationOf({ layout: 'image-full' }, motif)).toBeNull();
    expect(decorationOf({ layout: 'bullets', decoration: 'none' }, motif)).toBeNull();
    expect(decorationOf({ layout: 'bullets', decoration: { graphic: 'dots' } }, motif)).toEqual({ graphic: 'dots', placement: 'background' });
    expect(decorationOf({ layout: 'bullets', decoration: { graphic: 'growth' } }, motif)).toEqual({ graphic: 'growth', placement: 'title' });
  });

  it('a title placement sits right of a short title and behind the content', () => {
    const v = validateDeckSpec(deck({ graphic: 'rocket' }));
    if (!v.ok) throw new Error(v.errors.join());
    const scene = layoutDeck(v.spec, theme, metrics).scenes[0]!;
    const paths = scene.elements.filter((e) => e.kind === 'path' && e.graphic === 'rocket');
    expect(paths.length).toBeGreaterThan(2);
    const title = scene.elements.find((e): e is TextElement => e.kind === 'text' && e.role === 'title')!;
    expect(scene.elements.indexOf(paths[0]!)).toBeLessThan(scene.elements.indexOf(title));
    expect((paths[0] as { x: number }).x).toBeGreaterThan(title.x + 200);
  });

  it('pptx draws graphics as named custom geometry with transparency', async () => {
    const v = validateDeckSpec(deck({ graphic: 'dots', placement: 'background' }));
    if (!v.ok) throw new Error(v.errors.join());
    const restore = hidePptxNodeDetection();
    try {
      const zip = await JSZip.loadAsync(await paintPptx(layoutDeck(v.spec, theme, metrics)));
      const xml = await zip.file('ppt/slides/slide1.xml')!.async('string');
      expect(xml).toContain('name="Graphic dots"');
      expect(xml).toContain('<a:custGeom>');
      expect(xml).toMatch(/<a:alpha val="\d+"\/>/);
    } finally {
      restore();
    }
  });
});

describe('style presets', () => {
  it('playful and corporate join bold, editorial and minimal, each a valid theme composing as one of the three', () => {
    expect(DECK_STYLES).toEqual(['bold', 'editorial', 'minimal', 'playful', 'corporate']);
    for (const s of DECK_STYLES) {
      const t = styledTheme(theme, s);
      expect(validateDeckTheme(t)).toEqual([]);
      expect(['bold', 'editorial', 'minimal']).toContain(styleComposition(s));
    }
    expect(styledTheme(theme, 'playful').cornerRadius).toBe(20);
    expect(styledTheme(theme, 'corporate').font.embedded).toBe('Liberation Sans');
  });

  it('the gallery deck lays out in playful and corporate with no overflow, with the motif drawn', () => {
    for (const s of ['playful', 'corporate'] as const) {
      const layout = layoutDeck(galleryDeck, styledTheme(theme, s), metrics);
      expect(layout.findings.filter((f) => f.kind === 'overflow')).toEqual([]);
      const graphics = new Set(layout.scenes.flatMap((sc) => sc.elements).flatMap((e) => (e.kind === 'path' && e.graphic ? [e.graphic] : [])));
      const m = DECK_STYLE_PRESETS[s].motif;
      for (const d of [m.cover, m.content]) if (d !== 'none') expect(graphics.has(d.graphic)).toBe(true);
      expect(paintSvg(layout).length).toBe(layout.scenes.length);
    }
  });
});
