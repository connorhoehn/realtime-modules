import type { ScenarioPack } from './ScenarioPack';
interface PartFile {
    file: string;
    /** The place in `ScenarioPack` this file fills. */
    part: string;
    optional?: true;
}
/** Each part of a pack that has a file of its own. Everything else is in `pack.json`. */
export declare const PART_FILES: readonly PartFile[];
export declare const PACK_FILE = "pack.json";
/** Every file of the folder the participant can be given, each once: the assets and the workspace's starting files. */
export declare function packContentPaths(pack: ScenarioPack): string[];
/** Every file of the folder the pack names, each once: the participant's, and the panel's own that try a release. */
export declare function packFilePaths(pack: ScenarioPack): string[];
export {};
//# sourceMappingURL=packFiles.d.ts.map