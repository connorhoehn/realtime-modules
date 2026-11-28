import { type DeckIconName } from './icon-data';
import type { PathElement } from './scene';
export declare const isIconName: (name: unknown) => name is DeckIconName;
/** An icon drawn in a `size` point square at (x, y); the stroke scales with it (2/24 of the size, at least 1 pt). */
export declare function iconElement(name: DeckIconName, x: number, y: number, size: number, color: string): PathElement;
//# sourceMappingURL=icons.d.ts.map