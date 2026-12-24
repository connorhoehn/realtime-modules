"use strict";
// realtime-modules/src/fileupload/MediaStore.ts
//
// MediaStore: content-addressed storage for a host's binary media (pictures,
// sound, video, 3D models). The generalised form of FileBlobStore: bytes are
// addressed by their sha256, and a host's own names for them ("logical keys",
// e.g. `assets/models/cup/cup.glb`) point at a sha256. Putting the same bytes
// twice stores one object.
//
// FileBlobStore is unchanged and stays the upload-id keyed store behind
// FileUploadService; FolderMediaStore is the folder backend of this interface.
//
// Mapping an object-store backend (not built here: the package ships no cloud
// SDK, so a host or a separate package supplies one that satisfies this
// interface structurally):
//   - objects at `blobs/<sha[0:2]>/<sha>`, with `type` as the object's
//     Content-Type; `put` streams to a temporary object (or multipart upload)
//     while hashing, then copies to the content address unless it exists;
//   - `stat` is a HEAD on the content address;
//   - `open` is a GET with a `Range` header (object stores honour ranges, so
//     video and GLB seeking work without a proxy);
//   - `url` returns a short-lived presigned GET (honour `ttlSeconds`), or the
//     host's proxy route when it streams through `serveMedia` instead;
//   - `link` / `list` keep logical keys as small reference objects under
//     `keys/<key>` (or in the host's own index), listed by prefix.
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FolderMediaStore = void 0;
exports.isSha256 = isSha256;
exports.normalizeMediaKey = normalizeMediaKey;
const crypto_1 = require("crypto");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const stream_1 = require("stream");
const SHA_RE = /^[0-9a-f]{64}$/;
const DEFAULT_TYPE = 'application/octet-stream';
function isSha256(value) {
    return typeof value === 'string' && SHA_RE.test(value);
}
function codeError(code, message) {
    return Object.assign(new Error(message), { code });
}
/**
 * Normalise a logical key: `/`-separated relative path, no empty, `.` or `..`
 * segments, no backslash or NUL. Returns null when the key is unusable.
 */
function normalizeMediaKey(key) {
    if (typeof key !== 'string' || !key || key.length > 1024)
        return null;
    if (key.includes('\0') || key.includes('\\'))
        return null;
    const segs = key.replace(/^\/+/, '').split('/');
    if (segs.some((s) => !s || s === '.' || s === '..'))
        return null;
    return segs.join('/');
}
/**
 * Folder backend. Layout under `baseDir`:
 *   blobs/<sha[0:2]>/<sha>         the bytes
 *   blobs/<sha[0:2]>/<sha>.json    { size, type }
 *   keys/<logical key>.ref         the sha256 the key points at
 *   tmp/                           in-flight writes (renamed into blobs/)
 */
class FolderMediaStore {
    baseDir;
    routeBase;
    constructor(opts) {
        this.baseDir = path.resolve(opts.baseDir);
        this.routeBase = (opts.routeBase ?? '/media').replace(/\/+$/, '');
    }
    /** Absolute path of the bytes for a sha256, or null if it is not a sha256. */
    blobPath(sha256) {
        if (!isSha256(sha256))
            return null;
        return path.join(this.baseDir, 'blobs', sha256.slice(0, 2), sha256);
    }
    keyPath(key) {
        const k = normalizeMediaKey(key);
        return k ? path.join(this.baseDir, 'keys', `${k}.ref`) : null;
    }
    async put(source, opts = {}) {
        if (opts.key !== undefined && !normalizeMediaKey(opts.key))
            throw codeError('BAD_KEY', 'invalid media key');
        const maxBytes = opts.maxBytes ?? Infinity;
        const stream = Buffer.isBuffer(source) || source instanceof Uint8Array
            ? stream_1.Readable.from([Buffer.from(source)])
            : source;
        const tmpDir = path.join(this.baseDir, 'tmp');
        await fs.promises.mkdir(tmpDir, { recursive: true });
        const tmp = path.join(tmpDir, (0, crypto_1.randomUUID)());
        const hash = (0, crypto_1.createHash)('sha256');
        let size = 0;
        try {
            await new Promise((resolve, reject) => {
                const out = fs.createWriteStream(tmp);
                let failed = false;
                const fail = (err) => {
                    if (failed)
                        return;
                    failed = true;
                    try {
                        stream.unpipe?.(out);
                    }
                    catch { /* */ }
                    out.destroy();
                    if (out.closed)
                        reject(err);
                    else
                        out.once('close', () => reject(err));
                };
                stream.on('data', (chunk) => {
                    if (failed)
                        return;
                    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                    size += buf.length;
                    if (size > maxBytes) {
                        fail(codeError('TOO_LARGE', `media exceeds ${maxBytes} byte cap`));
                        return;
                    }
                    hash.update(buf);
                });
                stream.on('error', fail);
                out.on('error', fail);
                out.on('finish', () => { if (!failed)
                    resolve(); });
                stream.pipe(out);
            });
        }
        catch (err) {
            await fs.promises.unlink(tmp).catch(() => undefined);
            throw err;
        }
        const sha256 = hash.digest('hex');
        const target = this.blobPath(sha256);
        let created = false;
        if (fs.existsSync(target)) {
            await fs.promises.unlink(tmp).catch(() => undefined);
        }
        else {
            await fs.promises.mkdir(path.dirname(target), { recursive: true });
            await fs.promises.rename(tmp, target);
            created = true;
        }
        const meta = await this.readMeta(sha256);
        const type = opts.type || meta?.type || DEFAULT_TYPE;
        if (!meta || (opts.type && meta.type !== opts.type)) {
            await fs.promises.writeFile(`${target}.json`, JSON.stringify({ size, type }));
        }
        if (opts.key !== undefined)
            await this.link(opts.key, sha256);
        return { sha256, size, type, created, ...(opts.key !== undefined ? { key: normalizeMediaKey(opts.key) } : {}) };
    }
    async readMeta(sha256) {
        const p = this.blobPath(sha256);
        if (!p)
            return null;
        try {
            return JSON.parse(await fs.promises.readFile(`${p}.json`, 'utf8'));
        }
        catch {
            return null;
        }
    }
    async stat(sha256) {
        const p = this.blobPath(sha256);
        if (!p)
            return null;
        try {
            const st = await fs.promises.stat(p);
            if (!st.isFile())
                return null;
            const meta = await this.readMeta(sha256);
            return { sha256, size: st.size, type: meta?.type || DEFAULT_TYPE };
        }
        catch {
            return null;
        }
    }
    async open(sha256, range) {
        const obj = await this.stat(sha256);
        if (!obj)
            return null;
        const p = this.blobPath(sha256);
        if (!range)
            return fs.createReadStream(p);
        const end = range.end ?? obj.size - 1;
        if (!Number.isInteger(range.start) || !Number.isInteger(end) || range.start < 0
            || range.start > end || end >= obj.size) {
            throw codeError('BAD_RANGE', `range ${range.start}-${range.end ?? ''} outside 0-${obj.size - 1}`);
        }
        return fs.createReadStream(p, { start: range.start, end });
    }
    async url(sha256, _opts) {
        if (!isSha256(sha256))
            throw codeError('BAD_ID', 'not a sha256');
        return `${this.routeBase}/${sha256}`;
    }
    async link(key, sha256) {
        const kp = this.keyPath(key);
        if (!kp)
            throw codeError('BAD_KEY', 'invalid media key');
        if (!(await this.stat(sha256)))
            throw codeError('NOT_FOUND', `no media ${sha256}`);
        await fs.promises.mkdir(path.dirname(kp), { recursive: true });
        const tmp = `${kp}.${(0, crypto_1.randomUUID)()}.tmp`;
        await fs.promises.writeFile(tmp, sha256);
        await fs.promises.rename(tmp, kp);
    }
    async resolve(key) {
        const kp = this.keyPath(key);
        if (!kp)
            return null;
        try {
            const sha = (await fs.promises.readFile(kp, 'utf8')).trim();
            return isSha256(sha) ? sha : null;
        }
        catch {
            return null;
        }
    }
    async list(keyPrefix = '') {
        const root = path.join(this.baseDir, 'keys');
        const out = [];
        const walk = async (dir) => {
            let entries;
            try {
                entries = await fs.promises.readdir(dir, { withFileTypes: true });
            }
            catch {
                return;
            }
            for (const e of entries) {
                const full = path.join(dir, e.name);
                if (e.isDirectory())
                    await walk(full);
                else if (e.isFile() && e.name.endsWith('.ref')) {
                    const key = path.relative(root, full).split(path.sep).join('/').slice(0, -4);
                    if (!key.startsWith(keyPrefix))
                        continue;
                    const sha = await this.resolve(key);
                    const obj = sha ? await this.stat(sha) : null;
                    if (obj)
                        out.push({ key, ...obj });
                }
            }
        };
        await walk(root);
        return out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    }
}
exports.FolderMediaStore = FolderMediaStore;
//# sourceMappingURL=MediaStore.js.map