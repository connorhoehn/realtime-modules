import { type DeckSpec } from '../DeckSpec';
import { type LayoutOptions } from './layouts';
import { type FontMetrics } from './metrics';
import { type DeckLayout, type Scene } from './scene';
import { type LayoutTheme } from './rules';
import type { DeckThemeSpec } from './themes';
/**
 * Lays out every slide of `spec`, then the Sources slide (paginated into
 * `sources`, `sources-2`, ... titled "Sources (1 of 2)" when the rows overflow one). `spec` must already
 * have passed `validateDeckSpec`, and `theme` (a `DeckThemeSpec`, or the older
 * `LayoutTheme`) `validateDeckTheme`; a deck that names its theme by `{ ref }`
 * gets the theme its host resolved. `fonts` must cover the theme's embedded
 * family in the regular, bold and italic styles the layouts use.
 */
export declare function layoutDeck(spec: DeckSpec, themeIn: DeckThemeSpec | LayoutTheme, fonts: FontMetrics, options?: LayoutOptions): DeckLayout;
/** Every `family|style` a scene draws text in, sorted. Painters check these against the fonts they hold. */
export declare function sceneFaces(scene: Scene): string[];
//# sourceMappingURL=layoutDeck.d.ts.map