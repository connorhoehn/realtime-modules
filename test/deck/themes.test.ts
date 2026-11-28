// Themes as data: the built-ins match today's palette, validation, contrast.

import { loadBundledFonts } from '../../src/deck/fonts';
import {
  BUILTIN_THEMES, FONT_PAIRS, GEOMETRY, builtinTheme, contrastRatio, layoutDeck, layoutTheme, mixHex,
  relativeLuminance, requiredContrast, titleSteps, validateDeckTheme, type DeckThemeSpec, type TextElement,
} from '../../src/deck/layout';
import { paletteFor } from '../../src/deck/theme';
import { DECK_THEME_RULE, validateDeckSpec } from '../../src/deck/DeckSpec';
import { DECKS, shortDeck } from './fixtures/decks';

const { metrics } = loadBundledFonts();

describe('built-in themes', () => {
  it.each(['product', 'engineering', 'plain'] as const)('%s carries exactly the old palette', (name) => {
    const t = BUILTIN_THEMES[name];
    const p = paletteFor(name);
    expect(t.colors).toMatchObject({ background: p.background, text: p.text, muted: p.muted, accent: p.accent, surface: p.panel, series: p.series });
    expect(t.colors.rule).toBe(mixHex(p.background, p.muted, 0.25));
    expect(validateDeckTheme(t)).toEqual([]);
  });

  it('derives the title steps from the type scale (display 48, title 34)', () => {
    expect(titleSteps(BUILTIN_THEMES.product.typeScale)).toEqual({ title: [48, 44, 40, 36, 34], section: [41, 39, 37, 35, 34], content: [34, 32, 30] });
  });

  it('layoutDeck gives the same scenes from the theme object as from the old LayoutTheme', () => {
    for (const spec of Object.values(DECKS)) {
      const name = spec.theme as 'product' | 'plain';
      expect(layoutDeck(spec, builtinTheme(name), metrics)).toEqual(layoutDeck(spec, layoutTheme(name), metrics));
    }
  });
});

describe('theme options in layout', () => {
  const custom = (patch: Partial<DeckThemeSpec>): DeckThemeSpec => ({ ...builtinTheme('product'), id: 'acme', name: 'Acme', ...patch });

  it('a logo is an image element with its asset id, and footer placements make room in the footer row', () => {
    for (const placement of ['top-left', 'top-right', 'footer-left', 'footer-right'] as const) {
      const { scenes, findings } = layoutDeck(shortDeck, custom({ logo: { assetId: 'asset-123', placement } }), metrics);
      // The short deck's image slide has no asset: that is its own finding, not the logo's.
      expect(findings.filter((f) => f.kind !== 'image-missing')).toEqual([]);
      for (const s of scenes) {
        const logo = s.elements.find((e) => e.kind === 'image' && e.assetId === 'asset-123');
        expect(logo).toBeDefined();
        const foot = s.elements.at(-1) as TextElement;
        expect(foot.role).toBe('footer');
        const l = logo as { x: number; y: number; w: number; h: number };
        if (placement.startsWith('top')) expect(l.y + l.h).toBeLessThanOrEqual(GEOMETRY.eyebrow.y);
        else expect(l.x + l.w <= foot.x || foot.x + foot.w <= l.x).toBe(true);
      }
    }
  });

  it('the footer can carry the title, the page numbers, both or nothing', () => {
    const text = (footer: DeckThemeSpec['footer']) => layoutDeck(shortDeck, custom({ footer }), metrics).scenes[1]!.elements
      .filter((e): e is TextElement => e.kind === 'text' && e.role === 'footer').map((e) => e.paragraphs[0]!.text);
    expect(text({ deckTitle: true, pageNumbers: true })).toEqual(['Platform review · 2 / 8']);
    expect(text({ deckTitle: true, pageNumbers: false })).toEqual(['Platform review']);
    expect(text({ deckTitle: false, pageNumbers: true })).toEqual(['2 / 8']);
    expect(text({ deckTitle: false, pageNumbers: false })).toEqual([]);
  });

  it('corner radius rounds panels, rule weight sets the accent rule, the type scale sets body text', () => {
    const at = (body: number) => {
      const t = custom({ cornerRadius: 8, ruleWeight: 4, typeScale: { ...builtinTheme().typeScale, body: { size: body, weight: 'regular' } } });
      return layoutDeck(shortDeck, t, metrics).scenes.flatMap((s) => s.elements);
    };
    const all = at(16);
    expect(all.some((e) => e.kind === 'rect' && e.radius === 8)).toBe(true);
    // The bold style's accent rule under each title: 56 wide, as thick as the rule weight.
    const rules = all.filter((e) => e.kind === 'rect' && e.w === 56 && e.h < 10);
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.every((e) => e.kind === 'rect' && e.h === 4)).toBe(true);
    // Body text never goes below the scale's body size; short content grows above it.
    const bodies = (els: typeof all) => els.filter((e): e is TextElement => e.kind === 'text' && e.role === 'body').map((e) => e.size);
    expect(Math.min(...bodies(all))).toBeGreaterThanOrEqual(16);
    expect(Math.min(...bodies(at(20)))).toBeGreaterThanOrEqual(20);
  });
});

describe('contrast', () => {
  it('matches known WCAG values', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBe(1);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
    // #767676 is the lightest grey that passes 4.5:1 on white; #777777 just fails.
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#3B82F6', '#FFFFFF')).toBeCloseTo(3.68, 2);
  });

  it('holds body roles to 4.5:1 and display and title roles to 3:1', () => {
    expect(requiredContrast(['display'])).toBe(3);
    expect(requiredContrast(['display', 'title'])).toBe(3);
    expect(requiredContrast(['title', 'body'])).toBe(4.5);
    expect(requiredContrast(['caption'])).toBe(4.5);
  });
});

describe('validateDeckTheme', () => {
  const good = (): DeckThemeSpec => ({ ...builtinTheme('product'), id: 'acme', name: 'Acme' });

  it('accepts a valid theme with a logo', () => {
    expect(validateDeckTheme({ ...good(), logo: { assetId: 'a1', placement: 'footer-right' }, cornerRadius: 6 })).toEqual([]);
  });

  it('rejects each kind of problem, collecting all of them', () => {
    const t = good() as unknown as Record<string, any>;
    t.colors = { ...t.colors, accent: 'red', rule: '#FFF', series: ['#111111'] };
    t.typeScale = { ...t.typeScale, body: { size: 60, weight: 'light' } };
    t.font = { office: 'Comic Sans MS', embedded: 'Comic Neue' };
    t.logo = { assetId: '', placement: 'middle' };
    t.ruleWeight = 40;
    t.cornerRadius = -1;
    t.footer = { deckTitle: 'yes' };
    t.id = 'has space';
    t.extra = 1;
    expect(validateDeckTheme(t)).toEqual([
      "theme: unknown field 'extra'",
      "theme.id: must match /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/ (letters, digits, '_' and '-')",
      'theme.colors.accent: must be a #RRGGBB hex colour',
      'theme.colors.rule: must be a #RRGGBB hex colour',
      'theme.colors.series: 1 colours, expected 6 to 8',
      'theme.typeScale.body.size: must be 12 to 28 pt',
      "theme.typeScale.body.weight: must be 'regular' or 'bold'",
      'theme.font: must be one of the bundled pairs (Calibri/Carlito, Arial/Liberation Sans, Georgia/Gelasio)',
      'theme.logo.assetId: must be a non-empty string of at most 200 characters',
      'theme.logo.placement: must be one of top-left, top-right, footer-left, footer-right',
      'theme.ruleWeight: must be 0 to 12 pt',
      'theme.cornerRadius: must be 0 to 24 pt',
      'theme.footer: expected { deckTitle: boolean, pageNumbers: boolean }',
    ]);
    expect(validateDeckTheme('product')).toEqual(['theme: expected an object']);
  });

  it('rejects low contrast with the ratio it found and the one it needs', () => {
    const t = good();
    t.colors = { ...t.colors, muted: '#AAAAAA', accent: '#3B82F6', text: '#999999' };
    expect(validateDeckTheme(t)).toEqual([
      'theme.colors.text: contrast 2.85:1 on background is below 4.5:1 (display, title, body text)',
      'theme.colors.muted: contrast 2.32:1 on background is below 4.5:1 (subtitle, caption text)',
      'theme.colors.accent: contrast 3.68:1 on background is below 4.5:1 (display, caption text)',
      'theme.colors.text: contrast 2.56:1 on surface is below 4.5:1 (body text)',
      'theme.colors.accentInk: contrast 3.68:1 on accent is below 4.5:1 (caption text)',
    ]);
  });

  it('rejects a display size below the title size, and lowercase hex is accepted', () => {
    const t = good();
    t.typeScale = { ...t.typeScale, display: { size: 24, weight: 'bold' } };
    t.colors = { ...t.colors, background: '#ffffff' };
    expect(validateDeckTheme(t)).toEqual(['theme.typeScale.display: must be at least the title size']);
    expect(FONT_PAIRS.arial).toEqual({ office: 'Arial', embedded: 'Liberation Sans' });
  });
});

describe('a deck names its theme by reference', () => {
  const deck = (theme: unknown) => ({ ...shortDeck, theme });
  const errors = (theme: unknown) => { const r = validateDeckSpec(deck(theme)); return r.ok ? [] : r.errors; };

  it('accepts the three names and { ref }', () => {
    for (const name of ['product', 'engineering', 'plain']) expect(errors(name)).toEqual([]);
    const r = validateDeckSpec(deck({ ref: ' acme-2026 ' }));
    expect(r.ok && r.spec.theme).toEqual({ ref: 'acme-2026' });
  });

  it('rejects colours, unknown names and bad ids', () => {
    expect(errors({ ref: 'acme', accent: '#FF0000' })).toEqual(["deck.theme: a deck names its theme and never describes it; only { ref } is accepted, not 'accent'"]);
    expect(errors({ colors: { background: '#000000' } })).toEqual(["deck.theme: a deck names its theme and never describes it; only { ref } is accepted, not 'colors'"]);
    expect(errors({ ...builtinTheme('product') })).toHaveLength(1);
    expect(errors('#FF0000')).toEqual(["deck.theme: must be 'product', 'engineering', 'plain' or { ref: '<theme id>' } naming a theme you were given"]);
    expect(errors(['product'])).toHaveLength(1);
    expect(errors({ ref: 'has space' })).toEqual(['deck.theme.ref: must match /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/ (a theme id you were given)']);
    expect(errors({})).toHaveLength(1);
  });

  it('the old helpers draw a reference as product; layoutDeck takes the resolved theme from its caller', () => {
    expect(paletteFor({ ref: 'acme' })).toBe(paletteFor('product'));
    expect(layoutTheme({ ref: 'acme' })).toEqual(layoutTheme('product'));
    const resolved = { ...builtinTheme('engineering'), id: 'acme', name: 'Acme' };
    const { scenes } = layoutDeck({ ...shortDeck, theme: { ref: 'acme' } }, resolved, metrics);
    // The cover is a colour field in the accent; a content slide takes the theme's background.
    expect(scenes[0]!.background).toBe('#32D3A6');
    expect(scenes[1]!.background).toBe('#0F1117');
  });

  it('tells a model it may only pick among the ids it is given', () => {
    expect(DECK_THEME_RULE).toContain('Pick only among the ids you were given');
  });
});
