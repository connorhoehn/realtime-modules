// 0.158.0: validateDeckSpec strips characters an exported file may not carry.
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import JSZip from 'jszip';
import { validateDeckSpec, stripControlCharacters } from '../../src/deck/DeckSpec';
import { renderPptx } from '../../src/deck/renderPptx';
import { hidePptxNodeDetection } from './pptxTestEnv';

let restore: () => void = () => {};
beforeAll(() => { restore = hidePptxNodeDetection(); });
afterAll(() => restore());

const SRC = { sources: [{ documentId: 'doc-1', title: 'Source' }] };
const BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F￾￿]/;

describe('deck text control characters', () => {
  it('stripControlCharacters keeps tab and line breaks and drops the rest', () => {
    expect(stripControlCharacters('a\u0000b\u0007c\u001Fd\u007Fe￾f')).toBe('abcdef');
    expect(stripControlCharacters('a\tb\nc\r\nd')).toBe('a\tb\nc\r\nd');
    expect(stripControlCharacters('lone \uD800 high, lone \uDC00 low, pair 😀')).toBe('lone  high, lone  low, pair 😀');
  });

  it('strips them from every text field and leaves the caller\'s object alone', () => {
    const input = {
      title: 'Q3\u0000 review',
      subtitle: 'Sub\u0008title',
      slides: [
        { id: 's1', layout: 'bullets', ...SRC, title: 'One\u001B', bullets: ['first\u0007 point', [{ text: 'run\u000C text' }]], notes: 'line one\nline\u0001 two' },
      ],
    };
    const result = validateDeckSpec(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(BAD.test(JSON.stringify(result.spec).replace(/\\u[0-9a-fA-F]{4}/g, (m) => JSON.parse(`"${m}"`)))).toBe(false);
    expect(result.spec.title).toBe('Q3 review');
    expect(result.spec.subtitle).toBe('Subtitle');
    expect(result.spec.slides[0]).toMatchObject({ title: 'One', bullets: ['first point', [{ text: 'run text' }]], notes: 'line one\nline two' });
    expect(input.title).toBe('Q3\u0000 review');
  });

  it('a text made only of control characters is refused as empty', () => {
    const result = validateDeckSpec({ title: '\u0000\u0001', slides: [{ id: 's1', layout: 'bullets', ...SRC, title: 'ok', bullets: ['b'] }] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toContain('deck.title: required');
  });

  it('the exported pptx parses as XML', async () => {
    const result = validateDeckSpec({ title: 'Deck\u0002', slides: [{ id: 's1', layout: 'bullets', ...SRC, title: 'Slide\u0003', bullets: ['b\u0004'] }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const bytes = await renderPptx(result.spec);
    const zip = await JSZip.loadAsync(bytes as any);
    for (const name of Object.keys(zip.files).filter((n) => n.endsWith('.xml'))) {
      expect(BAD.test(await zip.file(name)!.async('string'))).toBe(false);
    }
  });
});
