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
    const scene = (id, index, title, notes, build) => {
        const ctx = { m, theme, deckTheme, spec, options, findings, slideId: id };
        const elements = build(ctx);
        elements.push(...(0, layouts_1.footerElements)(ctx, (0, layouts_1.footerLine)(deckTheme, spec.title, index + 1, total)));
        return { id, index, title, notes, background: theme.background, elements };
    };
    const scenes = spec.slides.map((slide, index) => scene(slide.id, index, slide.title, notesFor(slide), (ctx) => layouts_1.LAYOUTS[slide.layout](ctx, slide)));
    const sources = (0, DeckSpec_1.deckSources)(spec);
    const closing = { id: theme_1.SOURCES_SLIDE_ID, layout: 'sources', title: theme_1.SOURCES_SLIDE_TITLE, eyebrow: 'Grounded in', sources };
    scenes.push(scene(closing.id, spec.slides.length, closing.title, sourcesNote(sources), (ctx) => (0, layouts_1.layoutSources)(ctx, closing)));
    return { stage: { width: scene_1.STAGE_WIDTH, height: scene_1.STAGE_HEIGHT }, scenes, findings };
}
/** Every `family|style` a scene draws text in, sorted. Painters check these against the fonts they hold. */
function sceneFaces(scene) {
    const faces = new Set();
    const visit = (e) => {
        if (e.kind === 'text')
            faces.add(`${e.font.embedded}|${e.style}`);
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