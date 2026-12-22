import { type PackValidation } from './validatePack';
/**
 * A pack from the text of its files by path inside the folder (`"cast.json"`).
 * The answer is `validatePack`'s, with each path naming the file first:
 * `"events.json [2].when.at"`. Files that are not part of the pack are passed
 * over, so a caller may hand in every text file it finds.
 */
export declare function packFromFiles(files: Record<string, string>): PackValidation;
//# sourceMappingURL=packFromFiles.d.ts.map