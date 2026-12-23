// A pack as a folder: which file holds which part, and which of its files the
// participant is handed.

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
  { file: 'groundwork.json', part: 'groundwork', optional: true },
  { file: 'stages.json', part: 'stages', optional: true },
  { file: 'workspace.json', part: 'workspace', optional: true },
  { file: 'release.json', part: 'release', optional: true },
  { file: 'flaws.json', part: 'panelOnly.flaws' },
  { file: 'rubric.json', part: 'panelOnly.rubric' },
  { file: 'checks.json', part: 'panelOnly.checks', optional: true },
  { file: 'decisions.json', part: 'panelOnly.decisions', optional: true },
];

export const PACK_FILE = 'pack.json';

/** Every file of the folder the participant can be given, each once: the assets and the workspace's starting files. */
export function packContentPaths(pack: ScenarioPack): string[] {
  const paths = [...pack.assets, ...(pack.workspace?.files ?? [])].map((file) => file.path);
  return [...new Set(paths)].sort();
}

/** Every file of the folder the pack names, each once: the participant's, and the panel's own that try a release. */
export function packFilePaths(pack: ScenarioPack): string[] {
  const { release } = pack;
  return [...new Set([...packContentPaths(pack), ...(release ? [release.check, ...release.on] : [])])].sort();
}
