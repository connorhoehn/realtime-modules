import type { IncomingMessage, ServerResponse } from 'http';
import { type MediaStore } from './MediaStore';
export interface MediaHandlerOptions {
    /** Default `private, max-age=31536000, immutable`: a sha256 names fixed bytes. */
    cacheControl?: string;
}
export type MediaHandler = (req: IncomingMessage, res: ServerResponse, sha256?: string) => Promise<void>;
/**
 * Parse a single `bytes=` range against a size. Returns null when the header
 * is absent, malformed or multi-range (serve the whole body, RFC 9110 §14.2),
 * 'unsatisfiable' when it is well-formed but outside the object.
 */
export declare function parseByteRange(header: string | undefined, size: number): {
    start: number;
    end: number;
} | 'unsatisfiable' | null;
export declare function createMediaHandler(store: MediaStore, opts?: MediaHandlerOptions): MediaHandler;
//# sourceMappingURL=serveMedia.d.ts.map