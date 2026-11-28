import { type DeckIconName } from './icon-data';
import type { PathElement } from './scene';
export declare const isIconName: (name: unknown) => name is DeckIconName;
/** An icon drawn in a `size` point square at (x, y); the stroke scales with it (2/24 of the size, at least 1 pt). */
export declare function iconElement(name: DeckIconName, x: number, y: number, size: number, color: string): PathElement;
export interface IconSvgOptions {
    /** Stroke colour (default `currentColor`, so the icon takes the surrounding text colour). */
    color?: string;
    /** Stroke width in the 24-unit grid (default 2). */
    strokeWidth?: number;
}
/**
 * A standalone SVG of icon `name`: `<svg xmlns=... viewBox="0 0 24 24">` with the
 * glyph's stroked paths, no width or height, stroked in `currentColor` by
 * default. For picker tiles and toolbars; `ICON_PATHS[name]` is the raw path
 * data when a host draws its own `<svg>`. Throws on an unknown name.
 */
export declare function iconSvg(name: DeckIconName, o?: IconSvgOptions): string;
//# sourceMappingURL=icons.d.ts.map