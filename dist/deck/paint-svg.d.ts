import type { DeckLayout, Scene } from './layout/scene';
export declare const SVG_SCENE_CONTENT_TYPE = "image/svg+xml";
/** One scene as a standalone SVG document. */
export declare function paintSceneSvg(scene: Scene, stage?: {
    width: number;
    height: number;
}): string;
/** Every scene of a laid-out deck, in order. */
export declare function paintSvg(layout: DeckLayout): string[];
//# sourceMappingURL=paint-svg.d.ts.map