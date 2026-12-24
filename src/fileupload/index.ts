// realtime-modules/src/fileupload/index.ts
//
// Subpath export: `@connorhoehn/realtime-modules/fileupload`.
//
// v0.18.0 — extracted from websocket-gateway. FileBlobStore (local-fs blob
// dir) travels as the zero-config default; metadata persistence is the
// FileUploadMetadataStore interface (in-memory default here, the gateway
// keeps its DynamoDB repository, which satisfies it structurally); channel
// authz is an injected hook. The gateway keeps its HTTP upload-routes.

export { FileUploadService } from './FileUploadService';
export type {
    FileUploadServiceOptions,
    FileUploadMetadataStore,
    FileUploadRow,
    // The contracts a consumer must satisfy to construct the service, plus
    // the status union its rows carry. All three appeared in exported
    // signatures while being nameable from nowhere.
    FileUploadMessageRouter,
    FileUploadLogger,
    FileUploadStatus,
} from './FileUploadService';
export { InMemoryFileUploadMetadataStore } from './FileUploadService';
export { uploadUrlFor, normalizeUploadBase, defaultUploadBase } from './uploadUrl';
export {
    FileBlobStore,
    resolveMaxBytes,
    resolveBlobDir,
    sanitizeUploadId,
    DEFAULT_BLOB_DIR,
    DEFAULT_MAX_BYTES,
} from './FileBlobStore';
export {
    FolderMediaStore,
    isSha256,
    normalizeMediaKey,
} from './MediaStore';
export type {
    MediaStore,
    MediaObject,
    MediaPutOptions,
    MediaPutResult,
    MediaRange,
    MediaUrlOptions,
    MediaListEntry,
    FolderMediaStoreOptions,
} from './MediaStore';
export { createMediaHandler, parseByteRange } from './serveMedia';
export type { MediaHandler, MediaHandlerOptions } from './serveMedia';
