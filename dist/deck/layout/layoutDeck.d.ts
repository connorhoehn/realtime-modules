import { type DeckSpec } from '../DeckSpec';
import { type LayoutOptions } from './layouts';
import { type FontMetrics } from './metrics';
import { type DeckLayout, type Scene } from './scene';
import { type LayoutTheme } from './rules';
import type { DeckThemeSpec } from './themes';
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
export declare function layoutDeck(spec: DeckSpec, themeIn: DeckThemeSpec | LayoutTheme, fonts: FontMetrics, options?: LayoutOptions): DeckLayout;
/** Every `family|style` a scene draws text in, sorted. Painters check these against the fonts they hold. */
export declare function sceneFaces(scene: Scene): string[];
//# sourceMappingURL=layoutDeck.d.ts.map