/**
 * `count` ascending keys between two neighbours (`undefined`: the start or the
 * end). They share a prefix that is random per call, so when two people insert
 * at the same place each block stays together instead of shuffling into the
 * other.
 */
export declare function keysBetween(after: string | undefined, before: string | undefined, count: number): string[];
/** The keys of a list nobody has touched yet. The same every time, so the same seed gives the same document. */
export declare function firstKeys(count: number): string[];
/** Ids in key order. The id settles equal keys, so every copy of the document agrees. */
export declare function inOrder(keys: ReadonlyMap<string, string>): string[];
/**
 * New keys that put `wanted` in that order. The listed rows share out the
 * places they already hold, so a row that is not listed (hidden by a filter,
 * or added by someone else at the same moment) stays where it is.
 */
export declare function reorder(keys: ReadonlyMap<string, string>, wanted: readonly string[]): Map<string, string>;
//# sourceMappingURL=rowOrder.d.ts.map