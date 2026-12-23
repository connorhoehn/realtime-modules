"use strict";
// A pack as a folder: which file holds which part, and which of its files the
// participant is handed.
Object.defineProperty(exports, "__esModule", { value: true });
exports.PACK_FILE = exports.PART_FILES = void 0;
exports.packContentPaths = packContentPaths;
exports.packFilePaths = packFilePaths;
/** Each part of a pack that has a file of its own. Everything else is in `pack.json`. */
exports.PART_FILES = [
    { file: 'brief.md', part: 'brief' },
    { file: 'cast.json', part: 'cast' },
    { file: 'facts.json', part: 'facts' },
    { file: 'events.json', part: 'events' },
    { file: 'groundwork.json', part: 'groundwork', optional: true },
    { file: 'stages.json', part: 'stages', optional: true },
    { file: 'workspace.json', part: 'workspace', optional: true },
    { file: 'release.json', part: 'release', optional: true },
    { file: 'flaws.json', part: 'panelOnly.flaws' },
    { file: 'rubric.json', part: 'panelOnly.rubric' },
    { file: 'checks.json', part: 'panelOnly.checks', optional: true },
    { file: 'decisions.json', part: 'panelOnly.decisions', optional: true },
];
exports.PACK_FILE = 'pack.json';
/** Every file of the folder the participant can be given, each once: the assets and the workspace's starting files. */
function packContentPaths(pack) {
    const paths = [...pack.assets, ...(pack.workspace?.files ?? [])].map((file) => file.path);
    return [...new Set(paths)].sort();
}
/** Every file of the folder the pack names, each once: the participant's, and the panel's own that try a release. */
function packFilePaths(pack) {
    const { release } = pack;
    return [...new Set([...packContentPaths(pack), ...(release ? [release.check, ...release.on] : [])])].sort();
}
//# sourceMappingURL=packFiles.js.map