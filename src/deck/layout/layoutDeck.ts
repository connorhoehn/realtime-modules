// layoutDeck(spec, theme, fonts) -> { stage, scenes, findings }.
//
// Pure and deterministic: no file system, network, clock or randomness, so the
// same spec, theme and metrics give deep-equal scenes, in Node or a browser.

import { deckSources, groupDeckSources, plainSlide, plainText, type DeckSlide, type DeckSource, type DeckSpec } from '../DeckSpec';
import { SOURCES_SLIDE_ID, SOURCES_SLIDE_TITLE, sourcesPageIds } from '../theme';
import { footerElements, footerLine, type LayoutContext, type LayoutOptions, type SourcesSlide } from './layouts';
import { ownSourcesSlideNamesAll } from './ownSources';
import { Measurer, type FontMetrics } from './metrics';
import { RICH_LAYOUTS, paginateSources, richSources } from './rich';
import { applyRuns, collectRuns, type RunsByText } from './emphasis';
import { decorationOf, placeDecoration } from './graphics';
import { DECK_STYLE_PRESETS, DEFAULT_GRID } from './themes';
import { STAGE_HEIGHT, STAGE_WIDTH, type DeckLayout, type DrawnElement, type LayoutFinding, type Scene, type SceneElement } from './scene';
import { layoutThemeOf, themeSpecOf, type LayoutTheme } from './rules';
import type { DeckThemeSpec } from './themes';

const citation = (s: DeckSource): string => {
  const ref = `${s.documentId}${s.anchor ? `#${s.anchor}` : ''}`;
  return `${s.title} — ${s.documentLabel ? `${s.documentLabel} (${ref})` : ref}`;
};
const sourcesNote = (sources: DeckSource[]): string => `Sources:\n${sources.map((s) => `- ${citation(s)}`).join('\n')}`;

/** The notes a slide ships with: what to say, then what it stands on (as the .pptx renderer writes them). */
function notesFor(slide: DeckSlide): string {
  return [...(slide.notes ? [slide.notes] : []), sourcesNote(slide.sources)].join('\n\n');
}

const isThemeSpec = (t: DeckThemeSpec | LayoutTheme): t is DeckThemeSpec => typeof (t as DeckThemeSpec).colors === 'object';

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
export function layoutDeck(spec: DeckSpec, themeIn: DeckThemeSpec | LayoutTheme, fonts: FontMetrics, options: LayoutOptions = {}): DeckLayout {
  const deckTheme = isThemeSpec(themeIn) ? themeIn : themeSpecOf(themeIn);
  const theme = isThemeSpec(themeIn) ? layoutThemeOf(themeIn) : themeIn;
  const findings: LayoutFinding[] = [];
  const m = new Measurer(fonts);
  // The Sources slide holds one row per source while they fit one page. Past that, it
  // compacts: sources of one conversation (`group`) or document collapse into one row.
  // Only when even the compact rows overflow does it paginate: "Sources (2 of 2)".
  // The speaker notes list every source either way.
  const sources = deckSources(spec);
  const sourcesCtx: LayoutContext = { m, theme, deckTheme, spec, options, findings: [], slideId: SOURCES_SLIDE_ID };
  const membersOf = new Map<DeckSource, DeckSource[]>();
  let pages = paginateSources(sourcesCtx, sources);
  let dense = false;
  if (pages.length > 1) {
    // A few rows past the page: the same rows in a denser table.
    dense = true;
    pages = paginateSources(sourcesCtx, sources, true);
  }
  if (pages.length > 1) {
    const groups = groupDeckSources(sources);
    if (groups.length < sources.length) {
      for (const g of groups) membersOf.set(g.row, g.sources);
      pages = paginateSources(sourcesCtx, groups.map((g) => g.row));
      dense = false;
      if (pages.length > 1) { dense = true; pages = paginateSources(sourcesCtx, groups.map((g) => g.row), true); }
    }
  }
  if (options.sourcesPages === 'unless-own' && ownSourcesSlideNamesAll(spec, options.optionalSource)) pages = [];
  const pageIds = sourcesPageIds(spec.slides.map((s) => s.id), pages.length);
  const pageNote = (rows: DeckSource[]): string => sourcesNote(rows.flatMap((r) => membersOf.get(r) ?? [r]));
  const total = spec.slides.length + pages.length;
  // Runs are keyed by their plain text, deck-wide: an agenda listing a slide's styled title styles it too.
  const runs: RunsByText = collectRuns(spec.slides.flatMap((s) => [s.title, ...(s.bullets ?? [])]));
  const motif = DECK_STYLE_PRESETS[deckTheme.style ?? 'bold'].motif;
  const margin = deckTheme.grid?.margin ?? DEFAULT_GRID.margin;
  const scene = (id: string, index: number, title: string, notes: string, build: (ctx: LayoutContext) => SceneElement[], slide?: DeckSlide): Scene => {
    const ctx: LayoutContext = { m, theme, deckTheme, spec, options, findings, slideId: id };
    const elements = build(ctx);
    const background = ctx.background ?? theme.background;
    const decoration = slide ? decorationOf(slide, motif) : null;
    if (decoration) {
      const before = new Set(elements);
      placeDecoration({ elements, background, colors: deckTheme.colors, margin, decoration });
      elements.forEach((e, i) => { if (!before.has(e)) elements[i] = { ...e, bind: { path: 'decoration', kind: 'graphic' } }; });
    }
    // The generated Sources slide paints no spec field, so it carries no bindings.
    if (!slide) elements.forEach((e, i) => { if (e.bind) { const { bind: _b, ...rest } = e; elements[i] = rest as SceneElement; } });
    applyRuns({ m, elements, background, theme: deckTheme, runs, findings, slideId: id });
    elements.push(...footerElements(ctx, footerLine(deckTheme, spec.title, index + 1, total)));
    return { id, index, title, notes, background, elements };
  };

  const scenes = spec.slides.map((slide, index) =>
    scene(slide.id, index, plainText(slide.title), notesFor(slide), (ctx) => RICH_LAYOUTS[slide.layout](ctx, plainSlide(slide)), slide));

  pages.forEach((rows, p) => {
    const many = pages.length > 1;
    const closing: SourcesSlide = {
      id: pageIds[p]!, layout: 'sources',
      title: many ? `${SOURCES_SLIDE_TITLE} (${p + 1} of ${pages.length})` : SOURCES_SLIDE_TITLE, eyebrow: 'Grounded in', sources: rows, ...(dense ? { dense } : {}),
    };
    scenes.push(scene(closing.id, spec.slides.length + p, closing.title, pageNote(rows), (ctx) => richSources(ctx, closing)));
  });

  return { stage: { width: STAGE_WIDTH, height: STAGE_HEIGHT }, scenes, findings };
}

/** Every `family|style` a scene draws text in, sorted. Painters check these against the fonts they hold. */
export function sceneFaces(scene: Scene): string[] {
  const faces = new Set<string>();
  const visit = (e: SceneElement | DrawnElement): void => {
    if (e.kind === 'text') {
      faces.add(`${e.font.embedded}|${e.style}`);
      if (e.paragraphs.some((p) => p.lines.some((l) => l.segments?.some((s) => s.bold)))) faces.add(`${e.font.embedded}|bold`);
    }
    else if (e.kind === 'chart') { for (const p of e.parts) visit(p); }
    else if (e.kind === 'table') { for (const p of e.parts) visit(p); }
  };
  for (const e of scene.elements) visit(e);
  return [...faces].sort();
}
