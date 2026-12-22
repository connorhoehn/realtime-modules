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
const ownSources_1 = require("./ownSources");
const metrics_1 = require("./metrics");
const rich_1 = require("./rich");
const emphasis_1 = require("./emphasis");
const graphics_1 = require("./graphics");
const themes_1 = require("./themes");
const scene_1 = require("./scene");
const rules_1 = require("./rules");
const citation = (s) => {
    const ref = `${s.documentId}${s.anchor ? `#${s.anchor}` : ''}`;
    return `${s.title} — ${s.documentLabel ? `${s.documentLabel} (${ref})` : ref}`;
};
const sourcesNote = (sources) => `Sources:\n${sources.map((s) => `- ${citation(s)}`).join('\n')}`;
/** The notes a slide ships with: what to say, then what it stands on (as the .pptx renderer writes them). */
function notesFor(slide) {
    return [...(slide.notes ? [slide.notes] : []), sourcesNote(slide.sources)].join('\n\n');
}
const isThemeSpec = (t) => typeof t.colors === 'object';
/**
 * Lays out every slide of `spec`, then the Sources slide (compacted to one row
 * per conversation or document when one row per source overflows the page, and
 * paginated into `sources`, `sources-2`, ... titled "Sources (1 of 2)" only when
 * the compact rows overflow too). A generated page never takes the id of one of
 * the deck's slides (`sourcesPageIds`), and `options.sourcesPages: 'unless-own'`
 * leaves the pages out when the deck's own `sources` slide names every source.
 * `spec` must already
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
    // The Sources slide holds one row per source while they fit one page. Past that, it
    // compacts: sources of one conversation (`group`) or document collapse into one row.
    // Only when even the compact rows overflow does it paginate: "Sources (2 of 2)".
    // The speaker notes list every source either way.
    const sources = (0, DeckSpec_1.deckSources)(spec);
    const sourcesCtx = { m, theme, deckTheme, spec, options, findings: [], slideId: theme_1.SOURCES_SLIDE_ID };
    const membersOf = new Map();
    let pages = (0, rich_1.paginateSources)(sourcesCtx, sources);
    let dense = false;
    if (pages.length > 1) {
        // A few rows past the page: the same rows in a denser table.
        dense = true;
        pages = (0, rich_1.paginateSources)(sourcesCtx, sources, true);
    }
    if (pages.length > 1) {
        const groups = (0, DeckSpec_1.groupDeckSources)(sources);
        if (groups.length < sources.length) {
            for (const g of groups)
                membersOf.set(g.row, g.sources);
            pages = (0, rich_1.paginateSources)(sourcesCtx, groups.map((g) => g.row));
            dense = false;
            if (pages.length > 1) {
                dense = true;
                pages = (0, rich_1.paginateSources)(sourcesCtx, groups.map((g) => g.row), true);
            }
        }
    }
    if (options.sourcesPages === 'unless-own' && (0, ownSources_1.ownSourcesSlideNamesAll)(spec, options.optionalSource))
        pages = [];
    const pageIds = (0, theme_1.sourcesPageIds)(spec.slides.map((s) => s.id), pages.length);
    const pageNote = (rows) => sourcesNote(rows.flatMap((r) => membersOf.get(r) ?? [r]));
    const total = spec.slides.length + pages.length;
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
    pages.forEach((rows, p) => {
        const many = pages.length > 1;
        const closing = {
            id: pageIds[p], layout: 'sources',
            title: many ? `${theme_1.SOURCES_SLIDE_TITLE} (${p + 1} of ${pages.length})` : theme_1.SOURCES_SLIDE_TITLE, eyebrow: 'Grounded in', sources: rows, ...(dense ? { dense } : {}),
        };
        scenes.push(scene(closing.id, spec.slides.length + p, closing.title, pageNote(rows), (ctx) => (0, rich_1.richSources)(ctx, closing)));
    });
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