import { type FontFileSet } from './fonts';
import type { Scene } from './layout/scene';
import type { DeckImageSet } from './paint-images';
export declare const PNG_CONTENT_TYPE = "image/png";
export interface PaintPngOptions {
    /** Font files for every family and style the scene uses (see `bundledFontFiles`). */
    fonts: FontFileSet;
    /** Output width in pixels (default 1920); height follows the stage's aspect. */
    width?: number;
    stage?: {
        width: number;
        height: number;
    };
    /** Image bytes by asset id or URL (see `paintSvg`). */
    images?: DeckImageSet;
}
/** Rasterises one scene to PNG bytes. Throws, without calling resvg, on a face it has no file for. */
export declare function paintPng(scene: Scene, options: PaintPngOptions): Buffer;
//# sourceMappingURL=paint-png.d.ts.map