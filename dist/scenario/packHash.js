"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.packHash = packHash;
const sha256_1 = require("lib0/hash/sha256");
const packFiles_1 = require("./packFiles");
/**
 * A pack's content in 64 characters, the same on every machine and whatever
 * order its fields were written in. Whoever plays a pack stores this beside its
 * version, and refuses to play the version again once the hash differs.
 *
 * A pack names its files and does not hold them. Give `contentHashes`, from each
 * path in `packContentPaths(pack)` to a hash of that file's bytes, and a changed
 * file changes the pack's hash too. A path that is left out throws, because the
 * hash would then vouch for a file nobody read.
 */
function packHash(pack, contentHashes) {
    const files = contentHashes && (0, packFiles_1.packContentPaths)(pack).map((path) => {
        if (!Object.hasOwn(contentHashes, path))
            throw new Error(`packHash: no content hash was given for "${path}"`);
        return [path, contentHashes[path]];
    });
    const bytes = (0, sha256_1.digest)(new TextEncoder().encode(canonicalJson(files?.length ? { pack, files } : { pack })));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
/** JSON with every object's keys in one fixed order, by code unit and not by the machine's language. */
function canonicalJson(value) {
    return JSON.stringify(value, (_key, item) => {
        if (typeof item !== 'object' || item === null || Array.isArray(item))
            return item;
        return Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)));
    });
}
//# sourceMappingURL=packHash.js.map