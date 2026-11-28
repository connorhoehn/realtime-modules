// Icon glyphs as scene paths: the bundled Lucide set (24 x 24, stroke 2) scaled
// to a box and stroked in one colour. Parsed once per glyph and cached.

import { ICON_PATHS, type DeckIconName } from './icon-data';
import { parsePath, transformPath, type PathCommand } from './path';
import type { PathElement } from './scene';

const cache = new Map<string, PathCommand[]>();

export const isIconName = (name: unknown): name is DeckIconName => typeof name === 'string' && Object.prototype.hasOwnProperty.call(ICON_PATHS, name);

function glyph(name: DeckIconName): PathCommand[] {
  let cmds = cache.get(name);
  if (!cmds) {
    cmds = ICON_PATHS[name].flatMap((d) => parsePath(d));
    cache.set(name, cmds);
  }
  return cmds;
}

/** An icon drawn in a `size` point square at (x, y); the stroke scales with it (2/24 of the size, at least 1 pt). */
export function iconElement(name: DeckIconName, x: number, y: number, size: number, color: string): PathElement {
  const s = size / 24;
  return {
    kind: 'path', x, y, w: size, h: size, icon: name,
    commands: transformPath(glyph(name), s, x, y),
    fill: null, stroke: { color, width: Math.max(1, Math.round(2 * s * 100) / 100) },
  };
}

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
export function iconSvg(name: DeckIconName, o: IconSvgOptions = {}): string {
  if (!isIconName(name)) throw new Error(`not an icon: '${String(name)}'`);
  const color = (o.color ?? 'currentColor').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const paths = ICON_PATHS[name].map((d) => `<path d="${d}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${o.strokeWidth ?? 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}
