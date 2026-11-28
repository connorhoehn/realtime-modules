"use strict";
// A deck theme as data: colour roles, a type scale, a font pair, a logo, rule
// and corner styles, and the footer. Pure and browser-safe.
//
// The three built-in themes carry exactly the values the old palette had, so a
// deck that names `product`, `engineering` or `plain` lays out as it did. A
// deck never carries colours itself: it names a built-in theme or a theme id
// (`{ ref }`) its host resolves to a `DeckThemeSpec` and hands to `layoutDeck`.
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONTRAST_STEP = exports.MAX_CORNER_RADIUS = exports.MAX_RULE_WEIGHT = exports.GRID_BOUNDS = exports.NUMBER_SIZE_BOUNDS = exports.TYPE_SIZE_BOUNDS = exports.MAX_SERIES_COLORS = exports.MIN_SERIES_COLORS = exports.THEME_ID_PATTERN = exports.CONTRAST_PAIRS = exports.HEX_COLOR = exports.BUILTIN_THEMES = exports.PLAIN_THEME = exports.ENGINEERING_THEME = exports.PRODUCT_THEME = exports.DECK_STYLE_PRESETS = exports.DEFAULT_NUMBER_STYLE = exports.DEFAULT_GRID = exports.DECK_STYLES = exports.FONT_PAIRS = void 0;
exports.styleComposition = styleComposition;
exports.styledTheme = styledTheme;
exports.builtinTheme = builtinTheme;
exports.titleSteps = titleSteps;
exports.relativeLuminance = relativeLuminance;
exports.contrastRatio = contrastRatio;
exports.requiredContrast = requiredContrast;
exports.validateDeckTheme = validateDeckTheme;
exports.assertDeckTheme = assertDeckTheme;
exports.normalizeHex = normalizeHex;
exports.adjustForContrast = adjustForContrast;
exports.deckThemeFromTokens = deckThemeFromTokens;
const theme_1 = require("../theme");
/** The bundled pairs. Each office family has an open family with identical advance widths. */
exports.FONT_PAIRS = {
    calibri: { office: 'Calibri', embedded: 'Carlito' },
    arial: { office: 'Arial', embedded: 'Liberation Sans' },
    /** A serif for headlines: PowerPoint names Georgia; Gelasio has its advance widths. */
    georgia: { office: 'Georgia', embedded: 'Gelasio' },
};
exports.DECK_STYLES = ['bold', 'editorial', 'minimal', 'playful', 'corporate'];
const BUILTIN_TYPE = {
    display: { size: 48, weight: 'bold' },
    title: { size: 34, weight: 'bold' },
    subtitle: { size: 20, weight: 'regular' },
    body: { size: 17, weight: 'regular' },
    caption: { size: 13, weight: 'regular' },
    number: { size: 72, weight: 'bold' },
};
exports.DEFAULT_GRID = { margin: 48, gutter: 24 };
/** Hero number style when a theme does not set one. */
exports.DEFAULT_NUMBER_STYLE = { size: 72, weight: 'bold' };
const builtin = (id, name, colors, font, style) => ({
    id, name, colors, typeScale: structuredCloneType(BUILTIN_TYPE), font: { ...font }, style,
    grid: { ...exports.DEFAULT_GRID },
    ruleWeight: Math.round(theme_1.ACCENT_HEIGHT_IN * 72 * 100) / 100, cornerRadius: 10,
    footer: { deckTitle: true, pageNumbers: true },
});
function structuredCloneType(t) {
    return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { ...v }]));
}
/**
 * The same theme composed in another style: the colours, logo and footer stay;
 * the style sets the headline face, the corner radius and the title weight.
 * `editorial` sets headlines in the Georgia/Gelasio pair, so the fonts handed to
 * layout and the painters must include Gelasio (`loadBundledFonts` does).
 */
exports.DECK_STYLE_PRESETS = {
    bold: {
        label: 'Bold', composition: 'bold', cornerRadius: (t) => t.cornerRadius || 10,
        titleWeight: 'bold', displayWeight: 'bold', numberWeight: 'bold', gradients: true, fieldOrnaments: true, tint: 0.9,
        motif: { cover: 'none', content: { graphic: 'blob', placement: 'corner' } },
    },
    editorial: {
        label: 'Editorial', composition: 'editorial', headingFont: exports.FONT_PAIRS.georgia, cornerRadius: (t) => Math.min(t.cornerRadius, 2),
        titleWeight: 'regular', displayWeight: 'regular', numberWeight: 'regular', gradients: false, fieldOrnaments: false, tint: 0.9,
        motif: { cover: { graphic: 'corner-bracket', placement: 'corner' }, content: 'none' },
    },
    minimal: {
        label: 'Minimal', composition: 'minimal', cornerRadius: () => 0,
        titleWeight: 'regular', displayWeight: 'bold', numberWeight: 'bold', gradients: false, fieldOrnaments: false, tint: 0.92,
        motif: { cover: 'none', content: 'none' },
    },
    playful: {
        label: 'Playful', composition: 'bold', font: exports.FONT_PAIRS.calibri, cornerRadius: () => 20,
        titleWeight: 'bold', displayWeight: 'bold', numberWeight: 'bold', gradients: true, fieldOrnaments: false, tint: 0.84,
        motif: { cover: { graphic: 'confetti', placement: 'corner' }, content: { graphic: 'blob-pair', placement: 'corner' } },
    },
    corporate: {
        label: 'Corporate', composition: 'bold', font: exports.FONT_PAIRS.arial, cornerRadius: () => 2,
        titleWeight: 'bold', displayWeight: 'bold', numberWeight: 'bold', gradients: false, fieldOrnaments: false, tint: 0.94,
        motif: { cover: { graphic: 'diagonals', placement: 'background' }, content: { graphic: 'corner-arcs', placement: 'corner' } },
    },
};
/** The composition a theme's style lays out as. */
function styleComposition(style) {
    return exports.DECK_STYLE_PRESETS[style ?? 'bold'].composition;
}
/**
 * The same theme composed in another style: the colours, logo and footer stay;
 * the style's preset sets the type pairing, the weights, the corner radius,
 * and (through the layouts) the effects and the graphics motif. `editorial`
 * sets headlines in the Georgia/Gelasio pair and `corporate` in Arial/Liberation
 * Sans, so the fonts handed to layout and the painters must include them
 * (`loadBundledFonts` does).
 */
function styledTheme(theme, style) {
    const p = exports.DECK_STYLE_PRESETS[style];
    const out = structuredClone(theme);
    out.style = style;
    out.id = theme.id.endsWith(`-${style}`) ? theme.id : `${theme.id}-${style}`.slice(0, 64);
    if (p.font)
        out.font = { ...p.font };
    if (p.headingFont)
        out.headingFont = { ...p.headingFont };
    else
        delete out.headingFont;
    out.cornerRadius = p.cornerRadius(theme);
    out.typeScale.display = { ...out.typeScale.display, weight: p.displayWeight };
    out.typeScale.title = { ...out.typeScale.title, weight: p.titleWeight };
    out.typeScale.number = { ...(out.typeScale.number ?? exports.DEFAULT_NUMBER_STYLE), weight: p.numberWeight };
    return out;
}
/** `product`: today's palette; the rule colour is the muted colour at 25% over the background, as before. */
exports.PRODUCT_THEME = builtin('product', 'Product', {
    background: '#FFFFFF', surface: '#F3F1FF', text: '#15161A', muted: '#6B7280', accent: '#6D4AFF', accentInk: '#FFFFFF',
    rule: '#DADCDF', series: ['#6D4AFF', '#12B5A5', '#F5A524', '#E5484D', '#2F80ED', '#8E8E93'],
}, exports.FONT_PAIRS.calibri, 'bold');
/** `engineering`: laid out in the Arial pair until a metric-compatible monospace is bundled. */
exports.ENGINEERING_THEME = builtin('engineering', 'Engineering', {
    background: '#0F1117', surface: '#1A1F2B', text: '#F2F4F8', muted: '#9AA3B2', accent: '#32D3A6', accentInk: '#0F1117',
    rule: '#32363E', series: ['#32D3A6', '#4C8DFF', '#F5A524', '#E5484D', '#B07CFF', '#9AA3B2'],
}, exports.FONT_PAIRS.arial, 'bold');
exports.PLAIN_THEME = builtin('plain', 'Plain', {
    background: '#FFFFFF', surface: '#F1F1F1', text: '#111111', muted: '#666666', accent: '#111111', accentInk: '#FFFFFF',
    rule: '#D9D9D9', series: ['#111111', '#666666', '#999999', '#444444', '#BBBBBB', '#2B2B2B'],
}, exports.FONT_PAIRS.arial, 'minimal');
exports.BUILTIN_THEMES = {
    product: exports.PRODUCT_THEME, engineering: exports.ENGINEERING_THEME, plain: exports.PLAIN_THEME,
};
/** A deep copy of a built-in theme (default `product`). */
function builtinTheme(name) {
    return structuredClone(exports.BUILTIN_THEMES[name ?? 'product']);
}
/**
 * The title size steps per kind of slide, derived from the type scale: the
 * cover runs from `display` down by 4 to `title`, a section from halfway
 * between them down by 2, a content slide `title`, -2, -4. The built-in scale
 * gives today's steps: 40/36/32/28, 34/32/30/28, 28/26/24.
 */
function titleSteps(scale) {
    const d = scale.display.size;
    const t = scale.title.size;
    const down = (from, by) => {
        const out = [];
        for (let s = from; s > t; s -= by)
            out.push(s);
        out.push(t);
        return out;
    };
    return { title: down(d, 4), section: down(Math.round((d + t) / 2), 2), content: [t, t - 2, t - 4] };
}
// ---------------------------------------------------------------------------
// Contrast (WCAG 2 relative luminance)
// ---------------------------------------------------------------------------
exports.HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
/** WCAG relative luminance of a `#RRGGBB` colour, 0 (black) to 1 (white). */
function relativeLuminance(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast ratio of two `#RRGGBB` colours, 1 to 21. */
function contrastRatio(a, b) {
    const [la, lb] = [relativeLuminance(a), relativeLuminance(b)];
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** 3:1 when every role a colour pair sets is display or title; 4.5:1 as soon as one is body-sized. */
function requiredContrast(roles) {
    return roles.every((r) => r === 'display' || r === 'title') ? 3 : 4.5;
}
/**
 * Which colour sets text on which, and in what roles. The accent sets the
 * eyebrow and links at caption size as well as key figures at display size, so
 * it is held to the body ratio; `muted` on `surface` sets no text the layouts
 * draw, so it is not checked.
 */
exports.CONTRAST_PAIRS = [
    { fg: 'text', bg: 'background', roles: ['display', 'title', 'body'] },
    { fg: 'muted', bg: 'background', roles: ['subtitle', 'caption'] },
    { fg: 'accent', bg: 'background', roles: ['display', 'caption'] },
    { fg: 'text', bg: 'surface', roles: ['body'] },
    { fg: 'accentInk', bg: 'accent', roles: ['caption'] },
];
// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------
exports.THEME_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
exports.MIN_SERIES_COLORS = 6;
exports.MAX_SERIES_COLORS = 8;
/** Sane point-size bounds per type role. */
exports.TYPE_SIZE_BOUNDS = {
    display: [24, 72], title: [18, 48], subtitle: [12, 36], body: [12, 28], caption: [9, 24],
};
/** Bounds for the optional hero-number size. */
exports.NUMBER_SIZE_BOUNDS = [36, 120];
/** Bounds for the grid margin and gutter, in points. */
exports.GRID_BOUNDS = { margin: [24, 96], gutter: [8, 48] };
exports.MAX_RULE_WEIGHT = 12;
exports.MAX_CORNER_RADIUS = 24;
const THEME_KEYS = new Set(['id', 'name', 'colors', 'typeScale', 'font', 'headingFont', 'style', 'grid', 'logo', 'ruleWeight', 'cornerRadius', 'footer']);
const COLOR_KEYS = new Set(['background', 'surface', 'text', 'muted', 'accent', 'accentInk', 'rule', 'series']);
const COLOR_ROLES = ['background', 'surface', 'text', 'muted', 'accent', 'accentInk', 'rule'];
const TYPE_ROLES = ['display', 'title', 'subtitle', 'body', 'caption'];
const PLACEMENTS = new Set(['top-left', 'top-right', 'footer-left', 'footer-right']);
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const unknownKeys = (o, allowed) => Object.keys(o).filter((k) => !allowed.has(k) && o[k] !== undefined);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const ratio = (v) => `${Math.round(v * 100) / 100}:1`;
/**
 * Checks a theme and returns every problem it found (empty when it is usable),
 * in the deck validator's style: `theme.colors.accent: ...`.
 */
function validateDeckTheme(input) {
    const errors = [];
    if (!isObject(input))
        return ['theme: expected an object'];
    for (const k of unknownKeys(input, THEME_KEYS))
        errors.push(`theme: unknown field '${k}'`);
    if (typeof input.id !== 'string' || !exports.THEME_ID_PATTERN.test(input.id))
        errors.push(`theme.id: must match ${exports.THEME_ID_PATTERN} (letters, digits, '_' and '-')`);
    if (typeof input.name !== 'string' || !input.name.trim())
        errors.push('theme.name: required');
    else if (input.name.length > 60)
        errors.push('theme.name: longer than 60 characters');
    const colors = input.colors;
    let hexOk = false;
    if (!isObject(colors))
        errors.push('theme.colors: expected an object');
    else {
        for (const k of unknownKeys(colors, COLOR_KEYS))
            errors.push(`theme.colors: unknown field '${k}'`);
        hexOk = true;
        for (const role of COLOR_ROLES) {
            if (typeof colors[role] !== 'string' || !exports.HEX_COLOR.test(colors[role])) {
                errors.push(`theme.colors.${role}: must be a #RRGGBB hex colour`);
                hexOk = false;
            }
        }
        const series = colors.series;
        if (!Array.isArray(series))
            errors.push(`theme.colors.series: expected ${exports.MIN_SERIES_COLORS} to ${exports.MAX_SERIES_COLORS} hex colours`);
        else {
            if (series.length < exports.MIN_SERIES_COLORS || series.length > exports.MAX_SERIES_COLORS) {
                errors.push(`theme.colors.series: ${series.length} colours, expected ${exports.MIN_SERIES_COLORS} to ${exports.MAX_SERIES_COLORS}`);
            }
            series.forEach((c, i) => {
                if (typeof c !== 'string' || !exports.HEX_COLOR.test(c))
                    errors.push(`theme.colors.series[${i}]: must be a #RRGGBB hex colour`);
            });
        }
        if (hexOk) {
            const c = colors;
            for (const pair of exports.CONTRAST_PAIRS) {
                const need = requiredContrast(pair.roles);
                const got = contrastRatio(c[pair.fg], c[pair.bg]);
                if (got < need)
                    errors.push(`theme.colors.${pair.fg}: contrast ${ratio(got)} on ${pair.bg} is below ${ratio(need)} (${pair.roles.join(', ')} text)`);
            }
        }
    }
    const scale = input.typeScale;
    if (!isObject(scale))
        errors.push('theme.typeScale: expected an object');
    else {
        for (const k of unknownKeys(scale, new Set([...TYPE_ROLES, 'number'])))
            errors.push(`theme.typeScale: unknown field '${k}'`);
        if (scale.number !== undefined) {
            const s = scale.number;
            const [lo, hi] = exports.NUMBER_SIZE_BOUNDS;
            if (!isObject(s) || !isNum(s.size) || s.size < lo || s.size > hi || (s.weight !== 'regular' && s.weight !== 'bold') || unknownKeys(s, new Set(['size', 'weight'])).length) {
                errors.push(`theme.typeScale.number: expected { size: ${lo} to ${hi} pt, weight: 'regular' | 'bold' }`);
            }
        }
        let sizesOk = true;
        for (const role of TYPE_ROLES) {
            const s = scale[role];
            const [lo, hi] = exports.TYPE_SIZE_BOUNDS[role];
            if (!isObject(s)) {
                errors.push(`theme.typeScale.${role}: expected { size, weight }`);
                sizesOk = false;
                continue;
            }
            for (const k of unknownKeys(s, new Set(['size', 'weight'])))
                errors.push(`theme.typeScale.${role}: unknown field '${k}'`);
            if (!isNum(s.size) || s.size < lo || s.size > hi) {
                errors.push(`theme.typeScale.${role}.size: must be ${lo} to ${hi} pt`);
                sizesOk = false;
            }
            if (s.weight !== 'regular' && s.weight !== 'bold')
                errors.push(`theme.typeScale.${role}.weight: must be 'regular' or 'bold'`);
        }
        if (sizesOk) {
            const sz = (r) => scale[r].size;
            if (sz('display') < sz('title'))
                errors.push('theme.typeScale.display: must be at least the title size');
            if (sz('title') < sz('body'))
                errors.push('theme.typeScale.title: must be at least the body size');
        }
    }
    const font = input.font;
    const pairs = Object.values(exports.FONT_PAIRS);
    if (!isObject(font) || !pairs.some((p) => p.office === font.office && p.embedded === font.embedded) || unknownKeys(font, new Set(['office', 'embedded'])).length) {
        errors.push(`theme.font: must be one of the bundled pairs (${pairs.map((p) => `${p.office}/${p.embedded}`).join(', ')})`);
    }
    if (input.headingFont !== undefined) {
        const hf = input.headingFont;
        if (!isObject(hf) || !pairs.some((p) => p.office === hf.office && p.embedded === hf.embedded) || unknownKeys(hf, new Set(['office', 'embedded'])).length) {
            errors.push(`theme.headingFont: must be one of the bundled pairs (${pairs.map((p) => `${p.office}/${p.embedded}`).join(', ')})`);
        }
    }
    if (input.style !== undefined && !exports.DECK_STYLES.includes(input.style))
        errors.push(`theme.style: must be one of ${exports.DECK_STYLES.join(', ')}`);
    if (input.grid !== undefined) {
        const g = input.grid;
        if (!isObject(g))
            errors.push('theme.grid: expected { margin, gutter }');
        else {
            for (const k of unknownKeys(g, new Set(['margin', 'gutter'])))
                errors.push(`theme.grid: unknown field '${k}'`);
            for (const k of ['margin', 'gutter']) {
                const [lo, hi] = exports.GRID_BOUNDS[k];
                if (!isNum(g[k]) || g[k] < lo || g[k] > hi)
                    errors.push(`theme.grid.${k}: must be ${lo} to ${hi} pt`);
            }
        }
    }
    if (input.logo !== undefined) {
        const logo = input.logo;
        if (!isObject(logo))
            errors.push('theme.logo: expected { assetId, placement }');
        else {
            for (const k of unknownKeys(logo, new Set(['assetId', 'placement'])))
                errors.push(`theme.logo: unknown field '${k}'`);
            if (typeof logo.assetId !== 'string' || !logo.assetId.trim() || logo.assetId.length > 200)
                errors.push('theme.logo.assetId: must be a non-empty string of at most 200 characters');
            if (typeof logo.placement !== 'string' || !PLACEMENTS.has(logo.placement))
                errors.push(`theme.logo.placement: must be one of ${[...PLACEMENTS].join(', ')}`);
        }
    }
    if (!isNum(input.ruleWeight) || input.ruleWeight < 0 || input.ruleWeight > exports.MAX_RULE_WEIGHT)
        errors.push(`theme.ruleWeight: must be 0 to ${exports.MAX_RULE_WEIGHT} pt`);
    if (!isNum(input.cornerRadius) || input.cornerRadius < 0 || input.cornerRadius > exports.MAX_CORNER_RADIUS)
        errors.push(`theme.cornerRadius: must be 0 to ${exports.MAX_CORNER_RADIUS} pt`);
    const footer = input.footer;
    if (!isObject(footer) || typeof footer.deckTitle !== 'boolean' || typeof footer.pageNumbers !== 'boolean') {
        errors.push('theme.footer: expected { deckTitle: boolean, pageNumbers: boolean }');
    }
    else {
        for (const k of unknownKeys(footer, new Set(['deckTitle', 'pageNumbers'])))
            errors.push(`theme.footer: unknown field '${k}'`);
    }
    return errors;
}
/** Validate or throw, listing every problem. */
function assertDeckTheme(input) {
    const errors = validateDeckTheme(input);
    if (errors.length)
        throw new Error(`invalid DeckThemeSpec: ${errors.join('; ')}`);
    return input;
}
/** The fixed step a failing colour moves toward black or white, as a share of the distance. */
exports.CONTRAST_STEP = 0.05;
function mix(a, b, t) {
    const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const [ca, cb] = [parse(a), parse(b)];
    return `#${ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
/** `#rgb` or `#rrggbb` (any case) as `#RRGGBB`; anything else (rgba(), var(--x)) is undefined. */
function normalizeHex(value) {
    if (typeof value !== 'string')
        return undefined;
    const v = value.trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(v))
        return v.toUpperCase();
    if (/^#[0-9A-Fa-f]{3}$/.test(v))
        return `#${[...v.slice(1)].map((c) => c + c).join('')}`.toUpperCase();
    return undefined;
}
/**
 * Moves `color` toward black (on a light `against`) or white (on a dark one)
 * in fixed steps until it reaches `need`; returns the colour and the steps taken.
 */
function adjustForContrast(color, against, need) {
    const target = relativeLuminance(against) > 0.18 ? '#000000' : '#FFFFFF';
    for (let k = 0; k <= 1 / exports.CONTRAST_STEP; k += 1) {
        const c = k === 0 ? color : mix(color, target, Math.min(1, k * exports.CONTRAST_STEP));
        if (contrastRatio(c, against) >= need)
            return { color: c, steps: k };
    }
    return { color: target, steps: Math.round(1 / exports.CONTRAST_STEP) };
}
/**
 * A deck theme from design tokens and an optional brand. Pure. Colours a token
 * set lacks come from the `product` theme; a colour that fails its contrast
 * rule is moved toward black or white in `CONTRAST_STEP` steps until it
 * passes. Both are listed in `adjustments`. The result passes `validateDeckTheme`.
 */
function deckThemeFromTokens(tokens, brand) {
    const adjustments = [];
    const flat = isObject(tokens.colors) ? { ...tokens, ...tokens.colors } : { ...tokens };
    const fallback = exports.PRODUCT_THEME.colors;
    const pick = (role, keys, fb) => {
        for (const k of keys) {
            const hex = normalizeHex(flat[k]);
            if (hex)
                return hex;
        }
        adjustments.push(`${role}: no hex value in ${keys.join(' or ')}; used ${fb}`);
        return fb;
    };
    const background = pick('background', ['background'], fallback.background);
    let accent = brand ? normalizeHex(brand.accent) : undefined;
    if (brand && !accent)
        adjustments.push(`accent: the brand accent '${String(brand.accent)}' is not a hex colour; used the tokens' primary`);
    accent ??= pick('accent', ['primary'], fallback.accent);
    const text = pick('text', ['textPrimary'], fallback.text);
    const muted = pick('muted', ['textSecondary', 'textMuted'], fallback.muted);
    // A surface that barely differs from the background draws no visible panel;
    // tint the background toward the accent instead, as `product` does.
    let surface = normalizeHex(flat.surface);
    if (!surface || contrastRatio(surface, background) < 1.08) {
        const tinted = mix(background, accent, 0.08);
        adjustments.push(`surface: ${surface ?? 'missing'} is too close to the background to show a panel; used ${tinted}`);
        surface = tinted;
    }
    const rule = normalizeHex(flat.border) ?? mix(background, muted, 0.25);
    let accentInk = brand?.accentInk !== undefined ? normalizeHex(brand.accentInk) : undefined;
    if (brand?.accentInk !== undefined && !accentInk)
        adjustments.push(`accentInk: the brand accentInk '${String(brand.accentInk)}' is not a hex colour; used the tokens' inverse text`);
    accentInk ??= normalizeHex(flat.textInverse) ?? '#FFFFFF';
    const colors = { background, surface, text, muted, accent, accentInk, rule, series: [] };
    // Fix contrast in a fixed order: text and muted against the background,
    // text against the surface, the accent against the background, then the ink.
    const fix = (fg, bg) => {
        const need = Math.max(...exports.CONTRAST_PAIRS.filter((p) => p.fg === fg && p.bg === bg).map((p) => requiredContrast(p.roles)));
        const before = colors[fg];
        const got = contrastRatio(before, colors[bg]);
        if (got >= need)
            return;
        if (fg === 'accentInk') {
            // Ink is either light or dark: take whichever of white and black reads best before stepping.
            const best = contrastRatio('#FFFFFF', colors.accent) >= contrastRatio('#000000', colors.accent) ? '#FFFFFF' : '#000000';
            colors.accentInk = best;
            adjustments.push(`accentInk: ${before} is ${ratio(got)} on the accent ${colors.accent}, below ${ratio(need)}; used ${best} (${ratio(contrastRatio(best, colors.accent))})`);
            return;
        }
        const { color, steps } = adjustForContrast(before, colors[bg], need);
        colors[fg] = color;
        const way = relativeLuminance(colors[bg]) > 0.18 ? 'darkened' : 'lightened';
        adjustments.push(`${fg}: ${before} is ${ratio(got)} on ${bg} ${colors[bg]}, below ${ratio(need)}; ${way} in ${steps} step${steps === 1 ? '' : 's'} of ${exports.CONTRAST_STEP * 100}% to ${color} (${ratio(contrastRatio(color, colors[bg]))})`);
    };
    fix('text', 'background');
    fix('muted', 'background');
    fix('text', 'surface');
    fix('accent', 'background');
    fix('accentInk', 'accent');
    const seriesKeys = ['success', 'warning', 'danger', 'info', 'primaryDark'];
    const series = [colors.accent];
    for (const k of seriesKeys) {
        const hex = normalizeHex(flat[k]);
        if (hex && !series.includes(hex))
            series.push(hex);
    }
    for (const c of fallback.series)
        if (series.length < exports.MIN_SERIES_COLORS && !series.includes(c))
            series.push(c);
    if (series.length < exports.MIN_SERIES_COLORS)
        series.push(colors.muted);
    colors.series = series.slice(0, exports.MAX_SERIES_COLORS);
    const radiusRaw = isObject(tokens.borderRadius) ? tokens.borderRadius.md : flat.radiusMd;
    const radiusPx = typeof radiusRaw === 'number' ? radiusRaw : typeof radiusRaw === 'string' ? parseFloat(radiusRaw) : NaN;
    // CSS px are 0.75 pt.
    const cornerRadius = Number.isFinite(radiusPx) ? Math.min(exports.MAX_CORNER_RADIUS, Math.max(0, Math.round(radiusPx * 0.75 * 100) / 100)) : 0;
    const theme = {
        ...builtinTheme('product'),
        id: 'tokens',
        name: 'From design tokens',
        colors,
        font: { ...exports.FONT_PAIRS.arial },
        cornerRadius: cornerRadius || builtinTheme('product').cornerRadius,
        ...(brand?.logoAssetId ? { logo: { assetId: brand.logoAssetId, placement: 'top-right' } } : {}),
    };
    return { theme: brand?.style ? styledTheme(theme, brand.style) : theme, adjustments };
}
//# sourceMappingURL=themes.js.map