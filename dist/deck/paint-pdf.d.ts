import { type FontFileSet } from './fonts';
import type { DeckLayout } from './layout/scene';
export declare const PDF_CONTENT_TYPE = "application/pdf";
export interface PaintPdfOptions {
    /** Font files for every family and style the scenes use (see `bundledFontFiles`). */
    fonts: FontFileSet;
    /** Document title (defaults to the first scene's title). */
    title?: string;
    subject?: string;
    /** Fixed creation date, for byte-stable output. */
    creationDate?: Date;
    /** Deflate content streams (default true). */
    compress?: boolean;
}
/** Paints every scene to one PDF and resolves with its bytes. */
export declare function paintPdf(layout: DeckLayout, options: PaintPdfOptions): Promise<Buffer>;
//# sourceMappingURL=paint-pdf.d.ts.map