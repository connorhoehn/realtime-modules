// realtime-modules/src/fileupload/serveMedia.ts
//
// Framework-agnostic Node HTTP handler that serves MediaStore bytes with
// Range support (video and GLB seeking). Mount it on the route a store's
// `url()` points at, e.g. with Express:
//
//   const media = createMediaHandler(store);
//   app.get('/media/:sha', (req, res) => media(req, res, req.params.sha));
//
// or with plain node:http, letting it take the last path segment as the id.

import type { IncomingMessage, ServerResponse } from 'http';
import { isSha256, type MediaStore } from './MediaStore';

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
export function parseByteRange(header: string | undefined, size: number): { start: number; end: number } | 'unsatisfiable' | null {
    if (!header) return null;
    const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
    if (!m || (m[1] === '' && m[2] === '')) return null;
    if (m[1] === '') {
        const suffix = Number(m[2]);
        if (suffix === 0 || size === 0) return 'unsatisfiable';
        return { start: Math.max(0, size - suffix), end: size - 1 };
    }
    const start = Number(m[1]);
    const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    if (m[2] !== '' && Number(m[2]) < start) return null;
    if (start >= size) return 'unsatisfiable';
    return { start, end };
}

function lastSegment(url: string | undefined): string {
    const p = (url || '').split('?')[0];
    return decodeURIComponent(p.slice(p.lastIndexOf('/') + 1));
}

export function createMediaHandler(store: MediaStore, opts: MediaHandlerOptions = {}): MediaHandler {
    const cacheControl = opts.cacheControl ?? 'private, max-age=31536000, immutable';
    return async (req, res, sha256) => {
        const method = (req.method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
            res.writeHead(405, { Allow: 'GET, HEAD' }).end();
            return;
        }
        const id = sha256 ?? lastSegment(req.url);
        if (!isSha256(id)) {
            res.writeHead(400, { 'Content-Type': 'text/plain' }).end('bad media id');
            return;
        }
        const obj = await store.stat(id);
        if (!obj) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
            return;
        }
        const etag = `"${id}"`;
        const base = {
            'Accept-Ranges': 'bytes',
            'Cache-Control': cacheControl,
            ETag: etag,
        };
        const inm = req.headers['if-none-match'];
        if (inm && inm.split(',').map((s) => s.trim()).includes(etag)) {
            res.writeHead(304, base).end();
            return;
        }
        const rangeHeader = req.headers['if-range'] && req.headers['if-range'] !== etag
            ? undefined
            : (req.headers.range as string | undefined);
        const range = parseByteRange(rangeHeader, obj.size);
        if (range === 'unsatisfiable') {
            res.writeHead(416, { ...base, 'Content-Range': `bytes */${obj.size}` }).end();
            return;
        }
        const headers: Record<string, string | number> = {
            ...base,
            'Content-Type': obj.type,
            'Content-Length': range ? range.end - range.start + 1 : obj.size,
        };
        if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${obj.size}`;
        res.writeHead(range ? 206 : 200, headers);
        if (method === 'HEAD' || obj.size === 0) {
            res.end();
            return;
        }
        const body = await store.open(id, range ?? undefined);
        if (!body) {
            res.destroy();
            return;
        }
        await new Promise<void>((resolve) => {
            body.on('error', () => { res.destroy(); resolve(); });
            res.on('close', resolve);
            body.pipe(res);
        });
    };
}
