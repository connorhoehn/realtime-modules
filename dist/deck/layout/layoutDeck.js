"use strict";
// layoutDeck(spec, theme, fonts) -> { stage, scenes, findings }.
//
// Pure and deterministic: no file system, network, clock or randomness, so the
// same spec, theme and metrics give deep-equal scenes, in Node or a browser.
Object.defineProperty(exports, "__esModule", { value: true });
exports.layoutDeck = layoutDeck;
exports.sceneFaces = sceneFaces;
const DeckSpec_1 = require("../DeckSpec");
const theme_1 = require("../theme");
const layouts_1 = require("./layouts");
const metrics_1 = require("./metrics");
const rich_1 = require("./rich");
const emphasis_1 = require("./emphasis");
const graphics_1 = require("./graphics");
const themes_1 = require("./themes");
const scene_1 = require("./scene");
const rules_1 = require("./rules");
const citation = (s) => `${s.title} — ${s.documentId}${s.anchor ? `#${s.anchor}` : ''}`;
const sourcesNote = (sources) => `Sources:\n${sources.map((s) => `- ${citation(s)}`).join('\n')}`;
/** The notes a slide ships with: what to say, then what it stands on (as the .pptx renderer writes them). */
function notesFor(slide) {
    return [...(slide.notes ? [slide.notes] : []), sourcesNote(slide.sources)].join('\n\n');
}
const isThemeSpec = (t) => typeof t.colors === 'object';
/**
 * Lays out every slide of `spec`, then the Sources slide. `spec` must already
 * have passed `validateDeckSpec`, and `theme` (a `DeckThemeSpec`, or the older
 * `LayoutTheme`) `validateDeckTheme`; a deck that names its theme by `{ ref }`
 * gets the theme its host resolved. `fonts` must cover the theme's embedded
 * family in the regular, bold and italic styles the layouts use.
 */
function layoutDeck(spec, themeIn, fonts, options = {}) {
    const deckTheme = isThemeSpec(themeIn) ? themeIn : (0, rules_1.themeSpecOf)(themeIn);
    const theme = isThemeSpec(themeIn) ? (0, rules_1.layoutThemeOf)(themeIn) : themeIn;
    const findings = [];
    const m = new metrics_1.Measurer(fonts);
    const total = spec.slides.length + 1;
    // Runs are keyed by their plain text, deck-wide: an agenda listing a slide's styled title styles it too.
    const runs = (0, emphasis_1.collectRuns)(spec.slides.flatMap((s) => [s.title, ...(s.bullets ?? [])]));
    const motif = themes_1.DECK_STYLE_PRESETS[deckTheme.style ?? 'bold'].motif;
    const margin = deckTheme.grid?.margin ?? themes_1.DEFAULT_GRID.margin;
    const scene = (id, index, title, notes, build, slide) => {
        const ctx = { m, theme, deckTheme, spec, options, findings, slideId: id };
        const elements = build(ctx);
        const background = ctx.background ?? theme.background;
        const decoration = slide ? (0, graphics_1.decorationOf)(slide, motif) : null;
        if (decoration) {
            const before = new Set(elements);
            (0, graphics_1.placeDecoration)({ elements, background, colors: deckTheme.colors, margin, decoration });
            elements.forEach((e, i) => { if (!before.has(e))
                elements[i] = { ...e, bind: { path: 'decoration', kind: 'graphic' } }; });
        }
        // The generated Sources slide paints no spec field, so it carries no bindings.
        if (!slide)
            elements.forEach((e, i) => { if (e.bind) {
                const { bind: _b, ...rest } = e;
                elements[i] = rest;
            } });
        (0, emphasis_1.applyRuns)({ m, elements, background, theme: deckTheme, runs, findings, slideId: id });
        elements.push(...(0, layouts_1.footerElements)(ctx, (0, layouts_1.footerLine)(deckTheme, spec.title, index + 1, total)));
        return { id, index, title, notes, background, elements };
    };
    const scenes = spec.slides.map((slide, index) => scene(slide.id, index, (0, DeckSpec_1.plainText)(slide.title), notesFor(slide), (ctx) => rich_1.RICH_LAYOUTS[slide.layout](ctx, (0, DeckSpec_1.plainSlide)(slide)), slide));
    const sources = (0, DeckSpec_1.deckSources)(spec);
    const closing = { id: theme_1.SOURCES_SLIDE_ID, layout: 'sources', title: theme_1.SOURCES_SLIDE_TITLE, eyebrow: 'Grounded in', sources };
    scenes.push(scene(closing.id, spec.slides.length, closing.title, sourcesNote(sources), (ctx) => (0, rich_1.richSources)(ctx, closing)));
    return { stage: { width: scene_1.STAGE_WIDTH, height: scene_1.STAGE_HEIGHT }, scenes, findings };
}
/** Every `family|style` a scene draws text in, sorted. Painters check these against the fonts they hold. */
function sceneFaces(scene) {
    const faces = new Set();
    const visit = (e) => {
        if (e.kind === 'text') {
            faces.add(`${e.font.embedded}|${e.style}`);
            if (e.paragraphs.some((p) => p.lines.some((l) => l.segments?.some((s) => s.bold))))
                faces.add(`${e.font.embedded}|bold`);
        }
        else if (e.kind === 'chart') {
            for (const p of e.parts)
                visit(p);
        }
        else if (e.kind === 'table') {
            for (const p of e.parts)
                visit(p);
        }
    };
    for (const e of scene.elements)
        visit(e);
    return [...faces].sort();
}
//# sourceMappingURL=layoutDeck.js.map