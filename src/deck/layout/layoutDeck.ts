// layoutDeck(spec, theme, fonts) -> { stage, scenes, findings }.
//
// Pure and deterministic: no file system, network, clock or randomness, so the
// same spec, theme and metrics give deep-equal scenes, in Node or a browser.

import { deckSources, type DeckSlide, type DeckSource, type DeckSpec } from '../DeckSpec';
import { SOURCES_SLIDE_ID, SOURCES_SLIDE_TITLE, footerText } from '../theme';
import { LAYOUTS, footer, layoutSources, type LayoutContext, type LayoutOptions, type SourcesSlide } from './layouts';
import { Measurer, type FontMetrics } from './metrics';
import { STAGE_HEIGHT, STAGE_WIDTH, type DeckLayout, type LayoutFinding, type Scene, type SceneElement } from './scene';
import type { LayoutTheme } from './rules';

const citation = (s: DeckSource): string => `${s.title} — ${s.documentId}${s.anchor ? `#${s.anchor}` : ''}`;
const sourcesNote = (sources: DeckSource[]): string => `Sources:\n${sources.map((s) => `- ${citation(s)}`).join('\n')}`;

/** The notes a slide ships with: what to say, then what it stands on (as the .pptx renderer writes them). */
function notesFor(slide: DeckSlide): string {
  return [...(slide.notes ? [slide.notes] : []), sourcesNote(slide.sources)].join('\n\n');
}

/**
 * Lays out every slide of `spec`, then the Sources slide. `spec` must already
 * have passed `validateDeckSpec`. `fonts` must cover `theme.font.embedded` in
 * the regular, bold and italic styles the layouts use.
 */
export function layoutDeck(spec: DeckSpec, theme: LayoutTheme, fonts: FontMetrics, options: LayoutOptions = {}): DeckLayout {
  const findings: LayoutFinding[] = [];
  const m = new Measurer(fonts);
  const total = spec.slides.length + 1;
  const scene = (id: string, index: number, title: string, notes: string, build: (ctx: LayoutContext) => SceneElement[]): Scene => {
    const ctx: LayoutContext = { m, theme, spec, options, findings, slideId: id };
    const elements = build(ctx);
    elements.push(footer(ctx, footerText(spec.title, index + 1, total)));
    return { id, index, title, notes, background: theme.background, elements };
  };

  const scenes = spec.slides.map((slide, index) =>
    scene(slide.id, index, slide.title, notesFor(slide), (ctx) => LAYOUTS[slide.layout](ctx, slide)));

  const sources = deckSources(spec);
  const closing: SourcesSlide = { id: SOURCES_SLIDE_ID, layout: 'sources', title: SOURCES_SLIDE_TITLE, eyebrow: 'Grounded in', sources };
  scenes.push(scene(closing.id, spec.slides.length, closing.title, sourcesNote(sources), (ctx) => layoutSources(ctx, closing)));

  return { stage: { width: STAGE_WIDTH, height: STAGE_HEIGHT }, scenes, findings };
}

/** Every `family|style` a scene draws text in, sorted. Painters check these against the fonts they hold. */
export function sceneFaces(scene: Scene): string[] {
  const faces = new Set<string>();
  const visit = (e: SceneElement): void => {
    if (e.kind === 'text') faces.add(`${e.font.embedded}|${e.style}`);
    else if (e.kind === 'chart') { for (const p of e.parts) visit(p); }
    else if (e.kind === 'table') { for (const p of e.parts) visit(p); }
  };
  for (const e of scene.elements) visit(e);
  return [...faces].sort();
}
