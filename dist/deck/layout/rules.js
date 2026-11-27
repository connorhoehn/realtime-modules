"use strict";
// Geometry, fitting rules and layout themes, in points. The geometry is
// theme.ts's (inches) times 72, so a box sits where the existing painters put it.
Object.defineProperty(exports, "__esModule", { value: true });
exports.FONT_PAIRS = exports.RULES = exports.GEOMETRY = exports.CONTENT_WIDTH = exports.MARGIN = void 0;
exports.mixHex = mixHex;
exports.layoutThemeOf = layoutThemeOf;
exports.themeSpecOf = themeSpecOf;
exports.layoutTheme = layoutTheme;
const theme_1 = require("../theme");
const themes_1 = require("./themes");
Object.defineProperty(exports, "FONT_PAIRS", { enumerable: true, get: function () { return themes_1.FONT_PAIRS; } });
const scene_1 = require("./scene");
const PT = 72;
exports.MARGIN = theme_1.MARGIN_IN * PT;
exports.CONTENT_WIDTH = scene_1.STAGE_WIDTH - 2 * exports.MARGIN;
/** The master's furniture and the body region, in points. */
exports.GEOMETRY = {
    eyebrow: { x: exports.MARGIN, y: theme_1.EYEBROW_Y_IN * PT, w: exports.CONTENT_WIDTH, h: 0.28 * PT },
    title: { x: exports.MARGIN, y: theme_1.TITLE_Y_IN * PT, w: exports.CONTENT_WIDTH, h: theme_1.TITLE_HEIGHT_IN * PT },
    accent: { x: exports.MARGIN, y: theme_1.ACCENT_Y_IN * PT, w: theme_1.ACCENT_WIDTH_IN * PT, h: theme_1.ACCENT_HEIGHT_IN * PT },
    body: { x: exports.MARGIN, y: theme_1.BODY_Y_IN * PT, w: exports.CONTENT_WIDTH, h: theme_1.BODY_HEIGHT_IN * PT },
    footer: { x: exports.MARGIN, y: theme_1.FOOTER_Y_IN * PT, w: exports.CONTENT_WIDTH, h: theme_1.FOOTER_HEIGHT_IN * PT },
};
/** Fitting rules. Titles may shrink through their steps; body text never shrinks. */
exports.RULES = {
    titleSteps: { title: [40, 36, 32, 28], section: [34, 32, 30, 28], content: [28, 26, 24] },
    titlePitch: 1.1,
    titleMaxLines: 2,
    bulletSize: 18,
    bulletPitch: 1.4,
    bulletGap: 10,
    bulletIndent: 20,
    bulletChar: '•',
    eyebrowSize: 11,
    eyebrowLetterSpacing: 1.6,
    subtitleSize: 18,
    quoteSize: 24,
    quotePitch: 1.3,
    attributionSize: 14,
    imageAltSize: 16,
    footerSize: 10,
    chartFontSize: 11,
    chartLineWidth: 3,
    tableFontSize: 14,
    tablePitch: 1.2,
    tablePadding: 6,
    /** The chart caption band below a chart that has bullets. */
    chartCaptionHeight: 1.1 * PT,
    columnGap: 0.6 * PT,
    /** Inset of the quote and image text from their panel. */
    panelInset: 0.5 * PT,
    /** Standfirst region height on title and section slides. */
    standfirstHeight: 1.6 * PT,
};
/** `a` blended toward `b` by `t` (0 = a, 1 = b), as #RRGGBB. */
function mixHex(a, b, t) {
    const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const [ca, cb] = [parse(a), parse(b)];
    return `#${ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
/** The one place a theme's colour roles become the palette layout draws with. */
function layoutThemeOf(spec, name) {
    const c = spec.colors;
    return {
        name: name ?? (spec.id in themes_1.BUILTIN_THEMES ? spec.id : 'product'),
        background: c.background, text: c.text, muted: c.muted, accent: c.accent, panel: c.surface, grid: c.rule,
        series: [...c.series], font: { ...spec.font },
    };
}
/**
 * The theme a `LayoutTheme` stands for: the built-in it names, with its
 * colours and font pair. Lets `layoutDeck` keep taking a `LayoutTheme`.
 */
function themeSpecOf(theme) {
    const base = (0, themes_1.builtinTheme)(theme.name);
    return {
        ...base,
        colors: { ...base.colors, background: theme.background, surface: theme.panel, text: theme.text, muted: theme.muted, accent: theme.accent, rule: theme.grid, series: [...theme.series] },
        font: { ...theme.font },
    };
}
/**
 * The layout theme for a built-in theme name (default `product`). A `{ ref }`
 * cannot be resolved here (the host resolves it and passes the theme object to
 * `layoutDeck`), so it gets `product`, as the old renderers do.
 */
function layoutTheme(name) {
    const theme = typeof name === 'string' ? name : 'product';
    return layoutThemeOf(themes_1.BUILTIN_THEMES[theme], theme);
}
//# sourceMappingURL=rules.js.map