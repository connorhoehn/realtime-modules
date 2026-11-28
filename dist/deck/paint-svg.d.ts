import type { DeckLayout, Scene } from './layout/scene';
import { type DeckImageSet } from './paint-images';
export interface PaintSvgOptions {
    /** Image bytes by asset id or URL; drawn as embedded data. Absent: images are not drawn (the placeholder shows). */
    images?: DeckImageSet;
}
export declare const SVG_SCENE_CONTENT_TYPE = "image/svg+xml";
/** One scene as a standalone SVG document. */
export declare function paintSceneSvg(scene: Scene, stage?: {
    width: number;
    height: number;
}, options?: PaintSvgOptions): string;
/** Every scene of a laid-out deck, in order. */
export declare function paintSvg(layout: DeckLayout, options?: PaintSvgOptions): string[];
//# sourceMappingURL=paint-svg.d.ts.map