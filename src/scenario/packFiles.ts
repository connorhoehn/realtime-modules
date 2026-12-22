// A pack as a folder: which file holds which part, and which files are the
// pack's own and never the participant's.

import type { ScenarioPack } from './ScenarioPack';

interface PartFile {
  file: string;
  /** The place in `ScenarioPack` this file fills. */
  part: string;
  optional?: true;
}

/** Each part of a pack that has a file of its own. Everything else is in `pack.json`. */
export const PART_FILES: readonly PartFile[] = [
  { file: 'brief.md', part: 'brief' },
  { file: 'cast.json', part: 'cast' },
  { file: 'facts.json', part: 'facts' },
  { file: 'events.json', part: 'events' },
  { file: 'workspace.json', part: 'workspace', optional: true },
  { file: 'flaws.json', part: 'panelOnly.flaws' },
  { file: 'rubric.json', part: 'panelOnly.rubric' },
];

export const PACK_FILE = 'pack.json';

/** Beside the pack but no part of it: example answers for the panel, and the recorded lines. */
const SIDE_FOLDERS = ['exemplar/', 'voices/'];

/** Whether a path in the folder is the pack's own. Case is ignored because some file systems ignore it. */
export function isPackDefinition(path: string): boolean {
  const lower = path.toLowerCase();
  return lower === PACK_FILE || PART_FILES.some(({ file }) => file === lower) || SIDE_FOLDERS.some((folder) => lower.startsWith(folder));
}

/** Every file of the folder the participant can be given, each once: the assets and the workspace's starting files. */
export function packContentPaths(pack: ScenarioPack): string[] {
  const paths = [...pack.assets, ...(pack.workspace?.files ?? [])].map((file) => file.path);
  return [...new Set(paths)].sort();
}
