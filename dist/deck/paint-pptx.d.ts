import type { DeckLayout } from './layout/scene';
export declare const PPTX_SCENE_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export interface PaintPptxOptions {
    title?: string;
    subject?: string;
}
/** Paints every scene into one .pptx and resolves with its bytes. */
export declare function paintPptx(layout: DeckLayout, options?: PaintPptxOptions): Promise<Buffer>;
//# sourceMappingURL=paint-pptx.d.ts.map