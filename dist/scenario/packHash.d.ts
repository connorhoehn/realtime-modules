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
export declare function packHash(pack: ScenarioPack, contentHashes?: Record<string, string>): string;
//# sourceMappingURL=packHash.d.ts.map