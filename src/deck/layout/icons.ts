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
