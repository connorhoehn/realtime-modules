import type { ImageElement } from './layout/scene';
export interface DeckImageBytes {
    data: Uint8Array;
    type: 'image/png' | 'image/jpeg';
}
/** Asset id or URL -> bytes. */
export type DeckImageSet = Readonly<Record<string, DeckImageBytes>>;
/** The bytes for an element, when the set holds its asset id or URL. */
export declare function imageFor(e: ImageElement, images: DeckImageSet | undefined): DeckImageBytes | undefined;
/** Pixel width and height of a PNG or JPEG, or undefined when the header is not one. */
export declare function imageSize(img: DeckImageBytes): {
    width: number;
    height: number;
} | undefined;
/** The drawn rectangle of an image fitted to its frame (cover overflows the frame and is clipped; contain sits inside it). */
export declare function fitRect(e: ImageElement, size: {
    width: number;
    height: number;
}): {
    x: number;
    y: number;
    w: number;
    h: number;
};
/** Base64 of the bytes (no Buffer, so the SVG painter stays runtime-neutral). */
export declare function base64(data: Uint8Array): string;
//# sourceMappingURL=paint-images.d.ts.map