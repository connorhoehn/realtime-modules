import { digest } from 'lib0/hash/sha256';
import { packContentPaths } from './packFiles';
import type { ScenarioPack } from './ScenarioPack';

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
export function packHash(pack: ScenarioPack, contentHashes?: Record<string, string>): string {
  const files = contentHashes && packContentPaths(pack).map((path) => {
    if (!Object.hasOwn(contentHashes, path)) throw new Error(`packHash: no content hash was given for "${path}"`);
    return [path, contentHashes[path]];
  });
  const bytes: Uint8Array = digest(new TextEncoder().encode(canonicalJson(files?.length ? { pack, files } : { pack })));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** JSON with every object's keys in one fixed order, by code unit and not by the machine's language. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return item;
    return Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)));
  });
}
