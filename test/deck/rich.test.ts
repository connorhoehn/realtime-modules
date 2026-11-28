// The designed layouts: every layout in every style, the scene primitives
// (paths, ellipses, gradients, image slots), the icon set and the styles.

import JSZip from 'jszip';
import { validateDeckSpec, type DeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import {
  DECK_STYLES, ICON_CATALOGUE, ICON_CATEGORIES, ICON_NAMES, STAGE_HEIGHT, STAGE_WIDTH, builtinTheme, deckThemeFromTokens, iconElement, isIconName, layoutDeck, parsePath, pathData,
  slideCapacity, styledTheme, transformPath, validateDeckTheme, type DeckThemeSpec, type SceneElement,
} from '../../src/deck/layout';
import { paintPptx } from '../../src/deck/paint-pptx';
import { paintSvg } from '../../src/deck/paint-svg';
import { galleryDeck } from './fixtures/galleryDeck';
import { hidePptxNodeDetection } from './pptxTestEnv';

const { metrics } = loadBundledFonts();
const tokens = deckThemeFromTokens({ primary: '#5a61ff', textPrimary: '#0f172a', textSecondary: '#475569', background: '#f8fafc', surface: '#ffffff', border: '#e2e8f0', radiusMd: '6px' }, { accent: '#0B7A75' }).theme;
const bases: Record<string, DeckThemeSpec> = { product: builtinTheme('product'), engineering: builtinTheme('engineering'), tokens };

describe('parsePath', () => {
  it('reads absolute and relative moves, lines, H and V, and closes', () => {
    expect(parsePath('M1 2 l3 4 H10 v-2 z')).toEqual([
      { op: 'M', x: 1, y: 2 }, { op: 'L', x: 4, y: 6 }, { op: 'L', x: 10, y: 6 }, { op: 'L', x: 10, y: 4 }, { op: 'Z' },
    ]);
  });

  it('turns quadratics (Q, T) and smooth cubics (S) into cubics', () => {
    const q = parsePath('M0 0 Q 3 3 6 0 T 12 0');
    expect(q.map((c) => c.op)).toEqual(['M', 'C', 'C']);
    // The quadratic's control (3,3) becomes cubic controls two thirds of the way toward it.
    expect(q[1]).toEqual({ op: 'C', x1: 2, y1: 2, x2: 4, y2: 2, x: 6, y: 0 });
    // T reflects the previous control through the current point.
    expect(q[2]).toMatchObject({ op: 'C', x: 12, y: 0, y1: -2 });
    const s = parsePath('M0 0 C 1 1 2 1 3 0 s 2 -1 3 0');
    expect(s[2]).toEqual({ op: 'C', x1: 4, y1: -1, x2: 5, y2: -1, x: 6, y: 0 });
  });

  it('turns an arc into cubics that end where the arc ends', () => {
    const a = parsePath('M0 10 A10 10 0 0 1 20 10');
    expect(a[0]).toEqual({ op: 'M', x: 0, y: 10 });
    expect(a.slice(1).every((c) => c.op === 'C')).toBe(true);
    const end = a.at(-1)!;
    expect(end.op === 'C' && [Math.round(end.x * 1000) / 1000, Math.round(end.y * 1000) / 1000]).toEqual([20, 10]);
    // Relative arcs land on the same point.
    expect(parsePath('M0 10 a10 10 0 0 1 20 0').at(-1)).toEqual(end);
  });

  it('transforms and writes back a path', () => {
    const t = transformPath(parsePath('M0 0 L10 10 Z'), 2, 5, 5);
    expect(t).toEqual([{ op: 'M', x: 5, y: 5 }, { op: 'L', x: 25, y: 25 }, { op: 'Z' }]);
    expect(pathData(t)).toBe('M5 5L25 25Z');
  });
});

describe('icons', () => {
  it('an icon is a stroked path scaled from its 24-unit box, named for the painters', () => {
    expect(isIconName('rocket')).toBe(true);
    expect(isIconName('no-such-icon')).toBe(false);
    const e = iconElement('rocket', 10, 20, 48, '#123456');
    expect(e).toMatchObject({ kind: 'path', x: 10, y: 20, w: 48, h: 48, icon: 'rocket', fill: null, stroke: { color: '#123456' } });
    expect(e.commands.length).toBeGreaterThan(2);
  });

  it('the catalogue has one row per bundled icon, about 120 business icons, each labelled, categorised and searchable', () => {
    expect(ICON_NAMES.length).toBeGreaterThanOrEqual(120);
    expect(ICON_CATALOGUE.map((r) => r.name).sort()).toEqual([...ICON_NAMES].sort());
    for (const row of ICON_CATALOGUE) {
      expect(row.label).toMatch(/^[A-Z]/);
      expect(ICON_CATEGORIES).toContain(row.category);
      expect(row.keywords.length).toBeGreaterThan(0);
    }
    expect(ICON_CATALOGUE.filter((r) => r.keywords.includes('growth')).map((r) => r.name)).toEqual(expect.arrayContaining(['trending-up', 'rocket']));
    // Every glyph parses and stays inside its 24-unit box.
    for (const name of ICON_NAMES) {
      const e = iconElement(name, 0, 0, 24, '#000000');
      for (const c of e.commands) if (c.op !== 'Z') { expect(c.x).toBeGreaterThanOrEqual(-0.5); expect(c.x).toBeLessThanOrEqual(24.5); }
    }
  });
});

describe('styles', () => {
  it.each(Object.keys(bases))('styledTheme is a valid theme for every style (%s)', (name) => {
    for (const style of DECK_STYLES) {
      const t = styledTheme(bases[name]!, style);
      expect(t.style).toBe(style);
      expect(validateDeckTheme(t)).toEqual([]);
    }
  });
});

describe('the gallery deck in every layout, style and theme', () => {
  it('is a valid DeckSpec covering every layout', () => {
    const r = validateDeckSpec(galleryDeck);
    expect(r.ok).toBe(true);
    const layouts = new Set(galleryDeck.slides.map((s) => s.layout));
    for (const l of ['title', 'section', 'bullets', 'two-column', 'chart', 'quote', 'image', 'key-figures', 'table', 'comparison', 'timeline', 'agenda', 'closing',
      'big-quote', 'process', 'cards', 'matrix', 'big-number', 'image-text', 'image-full', 'people', 'funnel', 'kpi'] as const) expect(layouts.has(l)).toBe(true);
  });

  it.each(Object.keys(bases))('lays out with no overflow, every text inside its box and the stage (%s)', (name) => {
    for (const style of DECK_STYLES) {
      const { scenes, findings } = layoutDeck(galleryDeck, styledTheme(bases[name]!, style), metrics);
      // Only the image slots without assets are findings.
      expect(findings.filter((f) => f.kind !== 'image-missing' && f.kind !== 'title-wrapped')).toEqual([]);
      for (const s of scenes) for (const e of s.elements) {
        if (e.kind !== 'text') continue;
        expect({ style, slide: s.id, fits: e.usedHeight <= e.h + 0.011 }).toEqual({ style, slide: s.id, fits: true });
        expect({ style, slide: s.id, inStage: e.x >= -0.01 && e.y >= -0.01 && e.x + e.w <= STAGE_WIDTH + 0.01 && e.y + e.h <= STAGE_HEIGHT + 0.01 }).toEqual({ style, slide: s.id, inStage: true });
        // Narrow cards step type down rather than break a word: no line ends inside a word.
        // Lines joined by single spaces give back the paragraph only when every break fell between words.
        for (const p of e.paragraphs) expect({ slide: s.id, text: p.lines.map((l) => l.text.trim()).join(' ') }).toEqual({ slide: s.id, text: p.text.replace(/\s+/g, ' ').trim() });
      }
    }
  });

  it('reports each image slot without an asset as image-missing, and draws a placeholder there', () => {
    const { findings, scenes } = layoutDeck(galleryDeck, builtinTheme('product'), metrics);
    const missing = findings.filter((f) => f.kind === 'image-missing');
    expect(missing.length).toBeGreaterThan(0);
    for (const f of missing) {
      const scene = scenes.find((s) => s.id === f.slideId)!;
      expect(scene.elements.some((e) => e.kind === 'image' && e.assetId === null)).toBe(true);
      expect(scene.elements.some((e) => e.kind === 'path' && e.icon === 'image')).toBe(true);
    }
    // With an asset the slot is no finding.
    const withAsset: DeckSpec = { ...galleryDeck, slides: galleryDeck.slides.map((s) => (s.image ? { ...s, image: { ...s.image, assetId: 'asset-1' } } : s)) };
    expect(layoutDeck(withAsset, builtinTheme('product'), metrics).findings.filter((f) => f.kind === 'image-missing' && !f.region.startsWith('person'))).toEqual([]);
  });

  it('short content grows: a one-line quote is set larger than a long one', () => {
    const quoteSlide = galleryDeck.slides.find((s) => s.layout === 'quote')!;
    const size = (text: string) => {
      const deck: DeckSpec = { ...galleryDeck, slides: [{ ...quoteSlide, quote: { ...quoteSlide.quote!, text } }] };
      const q = layoutDeck(deck, builtinTheme('product'), metrics).scenes[0]!.elements.find((e) => e.kind === 'text' && e.role === 'quote');
      return q && q.kind === 'text' ? q.size : 0;
    };
    const long = 'A much longer quote that runs over several lines of the card, the way a real customer quote often does when it is copied in full from the interview notes. '.repeat(2).trim();
    expect(size('Short.')).toBeGreaterThan(size(long));
    expect(size(long)).toBeGreaterThanOrEqual(26);
  });

  it('slideCapacity answers for every layout in every style', () => {
    for (const style of DECK_STYLES) for (const l of new Set(galleryDeck.slides.map((s) => s.layout))) {
      const c = slideCapacity(l, styledTheme(builtinTheme('product'), style), metrics);
      expect(c.regions.length).toBeGreaterThan(0);
      for (const r of c.regions) expect({ l, style, r: r.region, ok: r.lines > 0 && r.charsPerLine > 0 }).toEqual({ l, style, r: r.region, ok: true });
    }
  });
});

describe('painting the primitives', () => {
  const layout = layoutDeck(galleryDeck, builtinTheme('product'), metrics);

  it('pptx keeps icons as custom geometry, gradients as gradFill and charts as native charts', async () => {
    const restore = hidePptxNodeDetection();
    try {
      const zip = await JSZip.loadAsync(await paintPptx(layout, { title: galleryDeck.title }));
      const xml = (await Promise.all(Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => zip.file(n)!.async('string')))).join('\n');
      expect(xml).toContain('<a:custGeom>');
      expect(xml).toMatch(/name="Icon [a-z-]+"/);
      expect(xml).toContain('<a:gradFill');
      expect(xml).toMatch(/<a:prstGeom prst="ellipse">/);
      expect(xml).toContain('<c:chart ');
      expect(Object.keys(zip.files).some((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))).toBe(true);
    } finally {
      restore();
    }
  });

  it('svg draws paths, ellipses and gradients, and has no href unless it is given images', () => {
    const svgs = paintSvg(layout);
    const all = svgs.join('\n');
    expect(all).toContain('<path');
    expect(all).toContain('<ellipse');
    expect(all).toContain('<linearGradient');
    for (const svg of svgs) expect(svg).not.toMatch(/href/i);
  });

  it('every element kind the layouts emit is one the painters know', () => {
    const known = new Set(['rect', 'ellipse', 'path', 'line', 'text', 'image', 'chart', 'table']);
    const kinds = new Set(layout.scenes.flatMap((s) => s.elements.map((e: SceneElement) => e.kind)));
    for (const k of kinds) expect(known.has(k)).toBe(true);
  });
});
