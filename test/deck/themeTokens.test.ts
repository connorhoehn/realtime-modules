// deckThemeFromTokens against values copied from the design system's token files.

import { contrastRatio, deckThemeFromTokens, validateDeckTheme } from '../../src/deck/layout';

/** The light preset (ui-components `lightTheme`), the colours and radius the generator reads. */
const LIGHT = {
  primary: '#5a61ff', primaryDark: '#4f55ff', danger: '#dc2626', success: '#16a34a', warning: '#d97706', info: '#2563eb',
  textPrimary: '#0f172a', textSecondary: '#475569', textMuted: '#64748b', textInverse: '#ffffff',
  background: '#f8fafc', surface: '#ffffff', surfaceOverlay: 'rgba(15, 23, 42, 0.5)', border: '#e2e8f0', radiusMd: '6px',
};

/** The dark preset (`darkTheme`). */
const DARK = {
  primary: '#8b91ff', primaryDark: '#646cff', danger: '#f87171', success: '#34d399', warning: '#fbbf24', info: '#38bdf8',
  textPrimary: '#f1f5f9', textSecondary: '#cbd5e1', textMuted: '#64748b', textInverse: '#0f172a',
  background: '#0f172a', surface: '#1e293b', border: '#334155', radiusMd: '6px',
};

/** `rawTokens`: nested colours and numeric radii. */
const RAW = {
  colors: {
    primary: '#3b82f6', primaryDark: '#1d4ed8', danger: '#dc2626', success: '#10b981', warning: '#f59e0b', info: '#0ea5e9',
    textPrimary: '#1e293b', textSecondary: '#64748b', textMuted: '#94a3b8', textInverse: '#ffffff',
    border: '#e2e8f0', background: '#f8fafc', surface: '#ffffff',
  },
  borderRadius: { sm: 4, md: 6, lg: 8 },
};

describe('deckThemeFromTokens', () => {
  it('the light preset gives a valid theme, tinting the near-white surface and darkening the primary one step', () => {
    const { theme, adjustments } = deckThemeFromTokens(LIGHT);
    expect(validateDeckTheme(theme)).toEqual([]);
    expect(theme.colors).toMatchObject({ background: '#F8FAFC', text: '#0F172A', muted: '#475569', accent: '#565CF2', rule: '#E2E8F0', accentInk: '#FFFFFF' });
    expect(theme.colors.series.slice(0, 5)).toEqual(['#565CF2', '#16A34A', '#D97706', '#DC2626', '#2563EB']);
    expect(theme.cornerRadius).toBe(4.5);
    expect(theme.font).toEqual({ office: 'Arial', embedded: 'Liberation Sans' });
    expect(adjustments).toEqual([
      expect.stringMatching(/^surface: #FFFFFF is too close to the background/),
      expect.stringMatching(/^accent: #5A61FF is 4\.\d+:1 on background #F8FAFC, below 4\.5:1; darkened in 1 step of 5% to #565CF2/),
    ]);
  });

  it('the dark preset keeps its own surface and needs no change', () => {
    const { theme, adjustments } = deckThemeFromTokens(DARK);
    expect(validateDeckTheme(theme)).toEqual([]);
    expect(theme.colors).toMatchObject({ background: '#0F172A', surface: '#1E293B', accent: '#8B91FF', accentInk: '#0F172A' });
    expect(adjustments).toEqual([]);
  });

  it('reads the nested rawTokens shape and darkens a primary that fails 4.5:1, saying so', () => {
    const { theme, adjustments } = deckThemeFromTokens(RAW);
    expect(validateDeckTheme(theme)).toEqual([]);
    expect(theme.cornerRadius).toBe(4.5);
    expect(contrastRatio(theme.colors.accent, theme.colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(adjustments).toEqual(expect.arrayContaining([
      expect.stringMatching(/^accent: #3B82F6 is 3\.\d+:1 on background #F8FAFC, below 4\.5:1; darkened in \d+ steps? of 5% to #[0-9A-F]{6}/),
    ]));
  });

  it('a brand accent replaces primary; a light brand on a dark theme is kept, a pale one on light is darkened', () => {
    const dark = deckThemeFromTokens(DARK, { accent: '#FFB000', logoAssetId: 'logo-1' });
    expect(dark.theme.colors.accent).toBe('#FFB000');
    expect(dark.theme.colors.series[0]).toBe('#FFB000');
    expect(dark.theme.logo).toEqual({ assetId: 'logo-1', placement: 'top-right' });
    expect(validateDeckTheme(dark.theme)).toEqual([]);

    const light = deckThemeFromTokens(LIGHT, { accent: '#FFB000', accentInk: '#FFFFFF' });
    expect(light.theme.colors.accent).not.toBe('#FFB000');
    expect(validateDeckTheme(light.theme)).toEqual([]);
    expect(light.adjustments.some((a) => a.startsWith('accent: #FFB000'))).toBe(true);
  });

  it('a brand ink that cannot be read on the accent is swapped for black or white', () => {
    const { theme, adjustments } = deckThemeFromTokens(DARK, { accent: '#FFB000', accentInk: '#FFFFFF' });
    expect(theme.colors.accentInk).toBe('#000000');
    expect(adjustments).toEqual([expect.stringMatching(/^accentInk: #FFFFFF is 1\.\d+:1 on the accent #FFB000/)]);
  });

  it('missing or non-hex tokens fall back to product values, listed; it is pure and deterministic', () => {
    const { theme, adjustments } = deckThemeFromTokens({ background: 'var(--bg)', primary: 'rgba(0,0,0,1)' }, { accent: 'teal' });
    expect(validateDeckTheme(theme)).toEqual([]);
    expect(adjustments[0]).toBe("background: no hex value in background; used #FFFFFF");
    expect(adjustments.some((a) => a.startsWith("accent: the brand accent 'teal' is not a hex colour"))).toBe(true);
    expect(deckThemeFromTokens(LIGHT, { accent: '#123456' })).toEqual(deckThemeFromTokens(LIGHT, { accent: '#123456' }));
    const input = structuredClone(LIGHT);
    deckThemeFromTokens(input);
    expect(input).toEqual(LIGHT);
  });
});
