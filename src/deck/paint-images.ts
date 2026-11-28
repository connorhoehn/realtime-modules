// Image bytes for the painters: what a host hands them for an image element,
// keyed by the element's asset id or URL. Only PNG and JPEG are drawn; the size
// is read from the header so every painter can crop to cover the same way.
// Pure, no I/O.

import type { ImageElement } from './layout/scene';

export interface DeckImageBytes {
  data: Uint8Array;
  type: 'image/png' | 'image/jpeg';
}

/** Asset id or URL -> bytes. */
export type DeckImageSet = Readonly<Record<string, DeckImageBytes>>;

/** The bytes for an element, when the set holds its asset id or URL. */
export function imageFor(e: ImageElement, images: DeckImageSet | undefined): DeckImageBytes | undefined {
  if (!images) return undefined;
  return (e.assetId ? images[e.assetId] : undefined) ?? (e.url ? images[e.url] : undefined);
}

/** Pixel width and height of a PNG or JPEG, or undefined when the header is not one. */
export function imageSize(img: DeckImageBytes): { width: number; height: number } | undefined {
  const b = img.data;
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[12] === 0x49 && b[13] === 0x48) {
    const u32 = (o: number): number => ((b[o]! << 24) >>> 0) + (b[o + 1]! << 16) + (b[o + 2]! << 8) + b[o + 3]!;
    return { width: u32(16), height: u32(20) };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o + 9 < b.length) {
      if (b[o] !== 0xff) return undefined;
      const marker = b[o + 1]!;
      const len = (b[o + 2]! << 8) + b[o + 3]!;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: (b[o + 5]! << 8) + b[o + 6]!, width: (b[o + 7]! << 8) + b[o + 8]! };
      }
      o += 2 + len;
    }
  }
  return undefined;
}

/** The drawn rectangle of an image fitted to its frame (cover overflows the frame and is clipped; contain sits inside it). */
export function fitRect(e: ImageElement, size: { width: number; height: number }): { x: number; y: number; w: number; h: number } {
  const s = e.fit === 'cover' ? Math.max(e.w / size.width, e.h / size.height) : Math.min(e.w / size.width, e.h / size.height);
  const w = size.width * s;
  const h = size.height * s;
  return { x: e.x + (e.w - w) / 2, y: e.y + (e.h - h) / 2, w, h };
}

/** Base64 of the bytes (no Buffer, so the SVG painter stays runtime-neutral). */
export function base64(data: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < data.length; i += 3) {
    const [a, b, c] = [data[i]!, data[i + 1], data[i + 2]];
    out += chars[a >> 2]! + chars[((a & 3) << 4) | ((b ?? 0) >> 4)]!;
    out += b === undefined ? '=' : chars[((b & 15) << 2) | ((c ?? 0) >> 6)]!;
    out += c === undefined ? '=' : chars[c & 63]!;
  }
  return out;
}
