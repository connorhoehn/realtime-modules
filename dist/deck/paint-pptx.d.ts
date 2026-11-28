import type { DeckLayout } from './layout/scene';
import { type DeckImageSet } from './paint-images';
export declare const PPTX_SCENE_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export interface PaintPptxOptions {
    title?: string;
    subject?: string;
    /** Image bytes by asset id or URL (PNG or JPEG); an image without bytes leaves the layout's placeholder showing. */
    images?: DeckImageSet;
}
/**
 * Turns the run sentinels into native DrawingML: `x-grad-FROM-TO` swaps the
 * run's solid fill for a gradient, `x-outline` swaps it for no fill (the
 * outline stays). Both restore lang="en-US".
 */
export declare function applyRunEffects(xml: string): string;
/** Swaps the solid fill of each shape named `Gradient <from> <to> <angle>` for a native linear gradient. */
export declare function applyGradients(xml: string): string;
/** Paints every scene into one .pptx and resolves with its bytes. */
export declare function paintPptx(layout: DeckLayout, options?: PaintPptxOptions): Promise<Buffer>;
//# sourceMappingURL=paint-pptx.d.ts.map