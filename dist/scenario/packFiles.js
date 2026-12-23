"use strict";
// A pack as a folder: which file holds which part, and which of its files the
// participant is handed.
Object.defineProperty(exports, "__esModule", { value: true });
exports.PACK_FILE = exports.PART_FILES = void 0;
exports.packContentPaths = packContentPaths;
/** Each part of a pack that has a file of its own. Everything else is in `pack.json`. */
exports.PART_FILES = [
    { file: 'brief.md', part: 'brief' },
    { file: 'cast.json', part: 'cast' },
    { file: 'facts.json', part: 'facts' },
    { file: 'events.json', part: 'events' },
    { file: 'workspace.json', part: 'workspace', optional: true },
    { file: 'flaws.json', part: 'panelOnly.flaws' },
    { file: 'rubric.json', part: 'panelOnly.rubric' },
    { file: 'checks.json', part: 'panelOnly.checks', optional: true },
];
exports.PACK_FILE = 'pack.json';
/** Every file of the folder the participant can be given, each once: the assets and the workspace's starting files. */
function packContentPaths(pack) {
    const paths = [...pack.assets, ...(pack.workspace?.files ?? [])].map((file) => file.path);
    return [...new Set(paths)].sort();
}
//# sourceMappingURL=packFiles.js.map