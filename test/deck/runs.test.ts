// Rich text runs: a title or bullet as runs with an emphasis, validated, laid
// out against the fill it sits on and painted natively in every painter.

import JSZip from 'jszip';
import { plainText, validateDeckSpec } from '../../src/deck/DeckSpec';
import { loadBundledFonts } from '../../src/deck/fonts';
import { DECK_STYLES, builtinTheme, layoutDeck, styledTheme, type TextElement } from '../../src/deck/layout';
import { resolveLook } from '../../src/deck/layout/emphasis';
import { applyRunEffects, paintPptx } from '../../src/deck/paint-pptx';
import { paintPdf } from '../../src/deck/paint-pdf';
import { paintSvg } from '../../src/deck/paint-svg';
import { galleryDeck } from './fixtures/galleryDeck';
import { hidePptxNodeDetection } from './pptxTestEnv';

const { metrics, files } = loadBundledFonts();
const src = [{ documentId: 'doc-1', title: 'Doc' }];
const deck = (slide: Record<string, unknown>): unknown => ({ title: 'T', slides: [{ id: 's1', layout: 'bullets', sources: src, ...slide }] });

describe('runs in the DeckSpec', () => {
  it('accepts a string or runs for a title and each bullet', () => {
    const v = validateDeckSpec(deck({ title: [{ text: 'Grow ' }, { text: 'faster', emphasis: 'accent' }], bullets: ['plain', [{ text: 'one ', emphasis: 'bold' }, { text: 'two' }]] }));
    if (!v.ok) throw new Error(v.errors.join('; '));
    expect(plainText(v.spec.slides[0]!.title)).toBe('Grow faster');
  });

  it('rejects empty runs, unknown emphases and unknown keys, and caps the joined text', () => {
    const errs = (slide: Record<string, unknown>): string[] => { const v = validateDeckSpec(deck(slide)); return v.ok ? [] : v.errors; };
    expect(errs({ title: [], bullets: ['x'] }).join()).toMatch(/must not be empty/);
    expect(errs({ title: [{ text: 'a', emphasis: 'blink' }], bullets: ['x'] }).join()).toMatch(/emphasis: must be one of/);
    expect(errs({ title: [{ text: 'a', color: 'red' }], bullets: ['x'] }).join()).toMatch(/unknown field 'color'/);
    expect(errs({ title: [{ text: '  ' }], bullets: ['x'] }).join()).toMatch(/text: must be a non-empty string/);
    expect(errs({ title: [{ text: 'a'.repeat(80) }, { text: 'b'.repeat(80) }], bullets: ['x'] }).join()).toMatch(/longer than 120/);
    expect(errs({ title: 'ok', bullets: [[{ text: 'x', emphasis: 'nope' }]] }).join()).toMatch(/bullets\[0\]\[0\]\.emphasis/);
  });
});

describe('runs in layout', () => {
  it('the gallery deck lays out with runs and no overflow in every style', () => {
    for (const style of DECK_STYLES) {
      const layout = layoutDeck(galleryDeck, styledTheme(builtinTheme('product'), style), metrics);
      expect(layout.findings.filter((f) => f.kind === 'overflow')).toEqual([]);
      const texts = layout.scenes.flatMap((s) => s.elements).filter((e): e is TextElement => e.kind === 'text');
      const styled = texts.flatMap((t) => t.paragraphs).filter((p) => p.runs);
      expect(styled.length).toBeGreaterThanOrEqual(4);
      // Runs join back to the paragraph text, and every line's segments join to the line.
      for (const p of styled) {
        expect(p.runs!.map((r) => r.text).join('')).toBe(p.text);
        for (const l of p.lines) expect(l.segments!.map((s) => s.text).join('')).toBe(l.text);
      }
    }
  });

  it('accent falls back to bold ink when the accent fails contrast on the fill', () => {
    const theme = builtinTheme('product');
    expect(resolveLook('accent', theme.colors.text, [theme.colors.background], theme, false).color).toBe(theme.colors.accent);
    const onAccent = resolveLook('accent', '#FFFFFF', [theme.colors.accent], { ...theme, colors: { ...theme.colors, series: [theme.colors.accent] } }, false);
    expect(onAccent).toEqual({ emphasis: 'accent', bold: true });
    expect(resolveLook('highlight', theme.colors.text, [theme.colors.background], theme, false).highlight).toMatch(/^#[0-9A-F]{6}$/);
    expect(resolveLook('outline', theme.colors.text, ['#FFFFFF'], theme, false)).toEqual({ emphasis: 'outline', bold: true });
  });

  it('image-full sets its words with a soft shadow', () => {
    const layout = layoutDeck(galleryDeck, builtinTheme('product'), metrics);
    const scene = layout.scenes.find((s) => s.id === 'imagefull')!;
    const shadowed = scene.elements.filter((e) => e.kind === 'text' && e.shadow);
    expect(shadowed.length).toBeGreaterThanOrEqual(2);
  });
});

describe('runs painted', () => {
  const v = validateDeckSpec({
    ...galleryDeck,
    slides: [...galleryDeck.slides, {
      id: 'every-emphasis', layout: 'bullets', sources: src,
      title: [{ text: 'Every ' }, { text: 'emphasis', emphasis: 'gradient' }, { text: ' at ' }, { text: 'once', emphasis: 'outline' }],
      bullets: [[{ text: 'A ' }, { text: 'highlight', emphasis: 'highlight' }, { text: ' and an ' }, { text: 'accent', emphasis: 'accent' }], [{ text: 'Bold', emphasis: 'bold' }, { text: ' and ' }, { text: 'underline', emphasis: 'underline' }]],
    }],
  });
  if (!v.ok) throw new Error(v.errors.join('; '));
  const layout = layoutDeck(v.spec, builtinTheme('product'), metrics);

  it('pptx writes native highlight, underline, outline and a gradient run fill', async () => {
    const restore = hidePptxNodeDetection();
    try {
      const zip = await JSZip.loadAsync(await paintPptx(layout, { title: galleryDeck.title }));
      const xml = (await Promise.all(Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => zip.file(n)!.async('string')))).join('\n');
      expect(xml).toContain('<a:highlight>');
      expect(xml).toContain('u="sng"');
      expect(xml).toMatch(/<a:rPr[^>]*>(?:(?!<\/a:rPr>)[\s\S])*<a:ln w=/);
      expect(xml).toMatch(/<a:rPr[^>]*>(?:(?!<\/a:rPr>)[\s\S])*<a:gradFill>/);
      expect(xml).not.toContain('x-grad');
      expect(xml).not.toContain('x-outline');
      expect(xml).toContain('<a:outerShdw');
    } finally {
      restore();
    }
  });

  it('applyRunEffects keeps the outline stroke fill and empties the glyph fill', () => {
    const rpr = '<a:rPr lang="x-outline" altLang="en-US"><a:ln w="12700"><a:solidFill><a:srgbClr val="111111"/></a:solidFill></a:ln><a:solidFill><a:srgbClr val="111111"/></a:solidFill></a:rPr>';
    expect(applyRunEffects(rpr)).toBe('<a:rPr lang="en-US"><a:ln w="12700"><a:solidFill><a:srgbClr val="111111"/></a:solidFill></a:ln><a:noFill/></a:rPr>');
  });

  it('svg draws styled runs as tspans, with a gradient, a highlight band and a shadow filter', () => {
    const svg = paintSvg(layout).join('\n');
    expect(svg).toContain('<tspan');
    expect(svg).toMatch(/gradientUnits="userSpaceOnUse"/);
    expect(svg).toContain('<feDropShadow');
    expect(svg).toMatch(/<tspan[^>]*fill="none" stroke=/);
  });

  it('pdf paints a deck with runs', async () => {
    const pdf = await paintPdf(layout, { fonts: files });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
