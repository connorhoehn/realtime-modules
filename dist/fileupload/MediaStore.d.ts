export interface MediaObject {
    sha256: string;
    size: number;
    /** MIME type recorded at put time; `application/octet-stream` if none. */
    type: string;
}
export interface MediaPutOptions {
    /** Logical key to link to the stored bytes (optional). */
    key?: string;
    /** MIME type to record with the bytes. */
    type?: string;
    /** Reject with code TOO_LARGE past this many bytes. Default: unlimited. */
    maxBytes?: number;
}
export interface MediaPutResult extends MediaObject {
    key?: string;
    /** False when identical bytes were already stored (nothing written). */
    created: boolean;
}
/** Inclusive byte range, as in HTTP `Range: bytes=start-end`. */
export interface MediaRange {
    start: number;
    end?: number;
}
export interface MediaUrlOptions {
    /** Lifetime of a signed URL, for backends that sign. Ignored by the folder backend. */
    ttlSeconds?: number;
}
export interface MediaListEntry extends MediaObject {
    key: string;
}
export interface MediaStore {
    /** Store bytes (stream or buffer); hashes while streaming, writes once per sha256. */
    put(source: NodeJS.ReadableStream | Buffer | Uint8Array, opts?: MediaPutOptions): Promise<MediaPutResult>;
    stat(sha256: string): Promise<MediaObject | null>;
    /** Read the bytes, or an inclusive range of them. Null if absent; rejects with BAD_RANGE when the range is unsatisfiable. */
    open(sha256: string, range?: MediaRange): Promise<NodeJS.ReadableStream | null>;
    /** A URL the browser can fetch the bytes from (a host route, or a signed URL). */
    url(sha256: string, opts?: MediaUrlOptions): Promise<string>;
    /** Logical keys under a prefix (a `/`-separated path prefix; '' lists all), sorted by key. */
    list(keyPrefix?: string): Promise<MediaListEntry[]>;
    /** Point a logical key at stored bytes. Rejects with NOT_FOUND if the sha256 is not stored. */
    link(key: string, sha256: string): Promise<void>;
    /** The sha256 a logical key points at, or null. */
    resolve(key: string): Promise<string | null>;
}
export declare function isSha256(value: unknown): value is string;
/**
 * Normalise a logical key: `/`-separated relative path, no empty, `.` or `..`
 * segments, no backslash or NUL. Returns null when the key is unusable.
 */
export declare function normalizeMediaKey(key: string): string | null;
export interface FolderMediaStoreOptions {
    baseDir: string;
    /** Route the host serves `serveMedia` on; `url()` returns `<routeBase>/<sha256>`. Default `/media`. */
    routeBase?: string;
}
/**
 * Folder backend. Layout under `baseDir`:
 *   blobs/<sha[0:2]>/<sha>         the bytes
 *   blobs/<sha[0:2]>/<sha>.json    { size, type }
 *   keys/<logical key>.ref         the sha256 the key points at
 *   tmp/                           in-flight writes (renamed into blobs/)
 */
export declare class FolderMediaStore implements MediaStore {
    readonly baseDir: string;
    readonly routeBase: string;
    constructor(opts: FolderMediaStoreOptions);
    /** Absolute path of the bytes for a sha256, or null if it is not a sha256. */
    blobPath(sha256: string): string | null;
    private keyPath;
    put(source: NodeJS.ReadableStream | Buffer | Uint8Array, opts?: MediaPutOptions): Promise<MediaPutResult>;
    private readMeta;
    stat(sha256: string): Promise<MediaObject | null>;
    open(sha256: string, range?: MediaRange): Promise<NodeJS.ReadableStream | null>;
    url(sha256: string, _opts?: MediaUrlOptions): Promise<string>;
    link(key: string, sha256: string): Promise<void>;
    resolve(key: string): Promise<string | null>;
    list(keyPrefix?: string): Promise<MediaListEntry[]>;
}
//# sourceMappingURL=MediaStore.d.ts.map