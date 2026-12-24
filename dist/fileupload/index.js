"use strict";
// realtime-modules/src/fileupload/index.ts
//
// Subpath export: `@connorhoehn/realtime-modules/fileupload`.
//
// v0.18.0 — extracted from websocket-gateway. FileBlobStore (local-fs blob
// dir) travels as the zero-config default; metadata persistence is the
// FileUploadMetadataStore interface (in-memory default here, the gateway
// keeps its DynamoDB repository, which satisfies it structurally); channel
// authz is an injected hook. The gateway keeps its HTTP upload-routes.
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseByteRange = exports.createMediaHandler = exports.normalizeMediaKey = exports.isSha256 = exports.FolderMediaStore = exports.DEFAULT_MAX_BYTES = exports.DEFAULT_BLOB_DIR = exports.sanitizeUploadId = exports.resolveBlobDir = exports.resolveMaxBytes = exports.FileBlobStore = exports.defaultUploadBase = exports.normalizeUploadBase = exports.uploadUrlFor = exports.InMemoryFileUploadMetadataStore = exports.FileUploadService = void 0;
var FileUploadService_1 = require("./FileUploadService");
Object.defineProperty(exports, "FileUploadService", { enumerable: true, get: function () { return FileUploadService_1.FileUploadService; } });
var FileUploadService_2 = require("./FileUploadService");
Object.defineProperty(exports, "InMemoryFileUploadMetadataStore", { enumerable: true, get: function () { return FileUploadService_2.InMemoryFileUploadMetadataStore; } });
var uploadUrl_1 = require("./uploadUrl");
Object.defineProperty(exports, "uploadUrlFor", { enumerable: true, get: function () { return uploadUrl_1.uploadUrlFor; } });
Object.defineProperty(exports, "normalizeUploadBase", { enumerable: true, get: function () { return uploadUrl_1.normalizeUploadBase; } });
Object.defineProperty(exports, "defaultUploadBase", { enumerable: true, get: function () { return uploadUrl_1.defaultUploadBase; } });
var FileBlobStore_1 = require("./FileBlobStore");
Object.defineProperty(exports, "FileBlobStore", { enumerable: true, get: function () { return FileBlobStore_1.FileBlobStore; } });
Object.defineProperty(exports, "resolveMaxBytes", { enumerable: true, get: function () { return FileBlobStore_1.resolveMaxBytes; } });
Object.defineProperty(exports, "resolveBlobDir", { enumerable: true, get: function () { return FileBlobStore_1.resolveBlobDir; } });
Object.defineProperty(exports, "sanitizeUploadId", { enumerable: true, get: function () { return FileBlobStore_1.sanitizeUploadId; } });
Object.defineProperty(exports, "DEFAULT_BLOB_DIR", { enumerable: true, get: function () { return FileBlobStore_1.DEFAULT_BLOB_DIR; } });
Object.defineProperty(exports, "DEFAULT_MAX_BYTES", { enumerable: true, get: function () { return FileBlobStore_1.DEFAULT_MAX_BYTES; } });
var MediaStore_1 = require("./MediaStore");
Object.defineProperty(exports, "FolderMediaStore", { enumerable: true, get: function () { return MediaStore_1.FolderMediaStore; } });
Object.defineProperty(exports, "isSha256", { enumerable: true, get: function () { return MediaStore_1.isSha256; } });
Object.defineProperty(exports, "normalizeMediaKey", { enumerable: true, get: function () { return MediaStore_1.normalizeMediaKey; } });
var serveMedia_1 = require("./serveMedia");
Object.defineProperty(exports, "createMediaHandler", { enumerable: true, get: function () { return serveMedia_1.createMediaHandler; } });
Object.defineProperty(exports, "parseByteRange", { enumerable: true, get: function () { return serveMedia_1.parseByteRange; } });
//# sourceMappingURL=index.js.map