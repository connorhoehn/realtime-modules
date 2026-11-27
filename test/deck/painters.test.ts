// The four painters over the same scenes: PowerPoint XML facts, an inert SVG,
// a PDF whose text and fonts match the scenes, and a PNG that refuses unknown fonts.

import JSZip from 'jszip';
import { bundledFontFiles, loadBundledFonts } from '../../src/deck/fonts';
import { layoutDeck, layoutTheme, type DeckLayout, type DrawnElement, type Scene, type SceneElement } from '../../src/deck/layout';
import { paintPdf } from '../../src/deck/paint-pdf';
import { paintPptx } from '../../src/deck/paint-pptx';
import { paintSceneSvg, paintSvg } from '../../src/deck/paint-svg';
import type { DeckSpec } from '../../src/deck/DeckSpec';
import { chartDeck, layoutsDeck, longDeck, shortDeck } from './fixtures/decks';
import { builtinTheme } from '../../src/deck/layout';
import { hidePptxNodeDetection } from './pptxTestEnv';
import { readPdf } from './pdfText';

let restoreRelease: () => void;
beforeAll(() => { restoreRelease = hidePptxNodeDetection(); });
afterAll(() => restoreRelease());

const { metrics, files } = loadBundledFonts();
const lay = (spec: DeckSpec): DeckLayout => layoutDeck(spec, layoutTheme(spec.theme), metrics);

/** Every drawn string of a scene in paint order: a bullet's mark, then its lines. */
function sceneStrings(scene: Scene): string[] {
  const out: string[] = [];
  const visit = (e: SceneElement | DrawnElement): void => {
    if (e.kind === 'text') {
      for (const p of e.paragraphs) p.lines.forEach((l, i) => { if (i === 0 && p.bullet) out.push(p.bullet.char); out.push(l.text); });
    } else if (e.kind === 'chart' || e.kind === 'table') e.parts.forEach(visit);
  };
  scene.elements.forEach(visit);
  return out;
}

describe('paintPptx', () => {
  it('writes one slide per scene with explicit sizes, zero insets, exact pitch, kerning and the office family', async () => {
    const layout = lay(shortDeck);
    const zip = await JSZip.loadAsync(await paintPptx(layout, { title: shortDeck.title }));
    const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    expect(slides).toHaveLength(layout.scenes.length);
    const xml = await zip.file('ppt/slides/slide2.xml')!.async('string');
    // Every run names its size and the office face; the embedded face never appears.
    const runs = xml.match(/<a:rPr\b[^>]*>/g) ?? [];
    expect(runs.length).toBeGreaterThan(0);
    for (const r of runs) {
      expect(r).toMatch(/\bsz="\d+"/);
      expect(r).toMatch(/\bkern="(100|0)"/);
    }
    expect(xml).toContain('typeface="Calibri"');
    expect(xml).not.toContain('Carlito');
    expect(xml).toMatch(/lIns="0" tIns="0" rIns="0" bIns="0"/);
    // Bullets: 18 pt at a 25.2 pt exact pitch, hanging indent, space before.
    expect(xml).toContain('sz="1800"');
    expect(xml).toContain('<a:spcPts val="2520"/>');
    expect(xml).toContain('<a:spcBef><a:spcPts val="1000"/></a:spcBef>');
    expect(xml).toMatch(/marL="254000" indent="-254000"/);
    // The title at its first step, bold, and the shrink safety net.
    expect(xml).toMatch(/<a:rPr[^>]*\bb="1"[^>]*sz="2800"|<a:rPr[^>]*sz="2800"[^>]*\bb="1"/);
    expect(xml).toContain('<a:normAutofit');
    // The paragraph is written unbroken.
    expect(xml).toContain('Cost per deploy fell 18%');
  });

  it('charts and the Sources table are native, carrying the pinned decisions', async () => {
    const layout = lay(chartDeck);
    const zip = await JSZip.loadAsync(await paintPptx(layout));
    const charts = Object.keys(zip.files).filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n));
    expect(charts).toHaveLength(2);
    const barXml = await zip.file(charts.sort()[0]!)!.async('string');
    expect(barXml).toContain('<c:max val="250"/>');
    expect(barXml).toContain('<c:majorUnit val="50"/>');
    expect(barXml).toContain('<c:tickLblSkip val="2"/>');
    expect(barXml).toContain('typeface="Arial"');
    const last = await zip.file(`ppt/slides/slide${layout.scenes.length}.xml`)!.async('string');
    expect(last).toContain('<a:tbl>');
    expect(last).toContain('doc-2#s2');
  });
});

describe('the new layouts in the painters', () => {
  it('pptx: stacked bar and pie are native charts, the table is native, a rounded theme writes roundRect', async () => {
    const layout = layoutDeck(layoutsDeck, { ...builtinTheme('product'), cornerRadius: 8 }, metrics);
    const zip = await JSZip.loadAsync(await paintPptx(layout));
    const charts = await Promise.all(Object.keys(zip.files).filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)).sort().map((n) => zip.file(n)!.async('string')));
    expect(charts).toHaveLength(2);
    expect(charts.some((x) => x.includes('<c:grouping val="stacked"/>') && x.includes('<c:overlap val="100"/>'))).toBe(true);
    expect(charts.some((x) => x.includes('<c:pieChart>'))).toBe(true);
    expect(await zip.file('ppt/slides/slide3.xml')!.async('string')).toContain('<a:tbl>');
    const quoteLayout = layoutDeck({ ...shortDeck }, { ...builtinTheme('product'), cornerRadius: 8 }, metrics);
    const qzip = await JSZip.loadAsync(await paintPptx(quoteLayout));
    expect(await qzip.file('ppt/slides/slide6.xml')!.async('string')).toContain('prstGeom prst="roundRect"');
  });

  it('svg draws pie wedges as polygons and rounded panels with rx; pdf keeps the text in scene order', async () => {
    const layout = layoutDeck(layoutsDeck, builtinTheme('product'), metrics);
    expect(paintSceneSvg(layout.scenes[6]!)).toContain('<polygon points=');
    expect(paintSceneSvg(layoutDeck(shortDeck, { ...builtinTheme('product'), cornerRadius: 8 }, metrics).scenes[5]!)).toContain(' rx="8"');
    const pdf = readPdf(await paintPdf(layout, { fonts: files, compress: false, creationDate: new Date(Date.UTC(2026, 0, 1)) }));
    expect(pdf.pageText).toEqual(layout.scenes.map(sceneStrings));
  });
});

describe('paintSvg', () => {
  it('is inert, in points, and names only the embedded family', () => {
    const layout = lay({ ...shortDeck, slides: [{ ...shortDeck.slides[1]!, bullets: ['Quoted <img src=x onerror="alert(1)"> stays text'] }] });
    const svgs = paintSvg(layout);
    expect(svgs).toHaveLength(2);
    for (const svg of svgs) {
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"')).toBe(true);
      expect(svg).not.toMatch(/href|\ssrc\s*=|<script|<foreignObject|<use\b|\son\w+\s*=/i);
      const families = new Set([...svg.matchAll(/font-family="([^"]+)"/g)].map((m) => m[1]));
      expect([...families]).toEqual(['Carlito']);
    }
    expect(svgs[0]).toContain('Quoted &lt;img src&#61;x onerror&#61;&quot;alert(1)&quot;&gt; stays text');
    // A 28 pt title is 28 user units: no pixel rescaling.
    expect(svgs[0]).toContain('font-size="28" font-weight="700"');
  });

  it('draws every scene string in order', () => {
    const scene = lay(shortDeck).scenes[3]!;
    const svg = paintSceneSvg(scene);
    const drawn = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));
    expect(drawn).toEqual(sceneStrings(scene));
  });
});

describe('paintPdf', () => {
  it('one page per scene, a bookmark each, embedded subset fonts, and the scenes text in order', async () => {
    for (const spec of [shortDeck, chartDeck, longDeck]) {
      const layout = lay(spec);
      const pdf = readPdf(await paintPdf(layout, { fonts: files, title: spec.title, compress: false, creationDate: new Date(Date.UTC(2026, 0, 1)) }));
      expect(pdf.pages).toHaveLength(layout.scenes.length);
      expect(pdf.pageText).toEqual(layout.scenes.map(sceneStrings));
      const embedded = [...pdf.src.matchAll(/\/BaseFont \/([A-Z]{6})\+([\w-]+)/g)].map((m) => m[2]);
      const faces = [...new Set(layout.scenes.flatMap((s) => s.elements.flatMap((e) => (e.kind === 'text' ? [e] : []))).map((t) => t.font.embedded))];
      expect(new Set(embedded.map((f) => f!.split('-')[0]))).toEqual(new Set(faces.map((f) => f.replace(' ', ''))));
      expect((pdf.src.match(/\/FontFile2 \d+ 0 R/g) ?? []).length).toBe(new Set(embedded).size);
      expect((pdf.src.match(/\/Outlines \d+ 0 R/g) ?? []).length).toBe(1);
      expect([...pdf.src.matchAll(/\/Title \((\d+)\. /g)].map((m) => Number(m[1]))).toEqual(layout.scenes.map((_s, i) => i + 1));
    }
  });

  it('refuses a scene whose fonts it was not given', async () => {
    await expect(paintPdf(lay(shortDeck), { fonts: { Carlito: { regular: files.Carlito!.regular! } } })).rejects.toThrow('paintPdf: no font file for Carlito bold');
  });
});

describe('paintPng', () => {
  const pngSize = (png: Buffer) => ({ sig: png.subarray(1, 4).toString('latin1'), width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

  it('renders a known family to the requested width', () => {
    const { paintPng } = jest.requireActual<typeof import('../../src/deck/paint-png')>('../../src/deck/paint-png');
    const scene = lay(shortDeck).scenes[1]!;
    expect(pngSize(paintPng(scene, { fonts: bundledFontFiles(), width: 800 }))).toEqual({ sig: 'PNG', width: 800, height: 450 });
  });

  it('refuses an unknown family with a thrown error, without calling resvg', () => {
    jest.isolateModules(() => {
      const calls: unknown[] = [];
      jest.doMock('@resvg/resvg-js', () => ({ Resvg: jest.fn((...args: unknown[]) => { calls.push(args); throw new Error('resvg must not be called'); }) }));
      const { paintPng } = require('../../src/deck/paint-png') as typeof import('../../src/deck/paint-png');
      const scene = lay(shortDeck).scenes[1]!;
      const renamed = JSON.parse(JSON.stringify(scene).replace(/"embedded":"Carlito"/g, '"embedded":"Brand Sans"')) as Scene;
      expect(() => paintPng(renamed, { fonts: bundledFontFiles() })).toThrow('paintPng: no font file for Brand Sans bold, Brand Sans regular');
      // Only one style missing is refused too.
      expect(() => paintPng(scene, { fonts: { Carlito: { regular: files.Carlito!.regular! } } })).toThrow('no font file for Carlito bold');
      expect(calls).toEqual([]);
      jest.dontMock('@resvg/resvg-js');
    });
  });
});
