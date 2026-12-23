// A scenario pack: everything one simulated round needs, as data. A brief, a
// cast, files, facts the cast can tell, and events that happen on a clock. The
// engine plays any pack and knows nothing about what the round is for, so a
// rehearsal of a steering meeting, a customer call and an incident drill are
// three packs, not three programs.
//
// On disk a pack is a folder, and `packFromFiles` puts it together. These are the
// types. `packSchema.ts` holds the rules for each field, and the compiler
// refuses a field that is in one file and not in the other.

/** A tab of the room a pack uses (`pad`, `sheet`, `workspace`). The host decides which names exist. */
export type SurfaceId = string;
export type CastId = string;
export type EventId = string;
export type FactId = string;
export type AssetId = string;

export interface ScenarioPack {
  id: string;
  /** Any text. A version that has been used never changes; an edit is a new version. */
  version: string;
  title: string;
  /** How long the round is planned to last. The engine never ends a round by itself. */
  minutes: number;
  surfaces: SurfaceId[];
  competencies: PackCompetency[];
  /** What the participant reads first, as Markdown. */
  brief: string;
  cast: CastMember[];
  assets: PackAsset[];
  facts: PackFact[];
  events: PackEvent[];
  workspace?: PackWorkspace;
  /** The assistant that is in the round with everybody, when the host has one. */
  assistant?: PackAssistant;
  /** What only the panel may see. `participantView` never reads it. */
  panelOnly: { flaws: PackFlaw[]; rubric: PackRubric[]; checks?: PackCheck[] };
}

/** Something the round shows about the participant. */
export interface PackCompetency {
  id: string;
  name: string;
}

/** A character. Its lines are stored text, spoken in one voice, so everyone who asks hears the same words. */
export interface CastMember {
  id: CastId;
  name: string;
  role: string;
  side: 'team' | 'client';
  /** The picture on the character's tile: a name or path the host knows. */
  portrait: string;
  voice: { speaker: string; instruct?: string };
  /** Stored ways of saying "I don't know that", used in turn. Whoever holds a fact needs at least one. */
  deflections: string[];
}

export interface PackAsset {
  id: AssetId;
  title: string;
  kind: 'csv' | 'markdown' | 'image' | 'notebook' | 'file';
  /** Where the file is, inside the pack's folder. */
  path: string;
  /** There from the start, or from the moment this event fires. */
  from: 'start' | EventId;
  /** The surface it opens in; without one, the host shows it as a file. */
  opensIn?: SurfaceId;
}

/** Something one character knows and says only when asked. */
export interface PackFact {
  id: FactId;
  holder: CastId;
  /** Words that lead to this fact, for whoever or whatever picks the answer to a question. */
  topics: string[];
  /** The exact words the character says. */
  text: string;
  /** The planted flaw this fact gives away (`panelOnly.flaws`). Panel only. */
  flaw?: string;
}

/**
 * When an event comes due, in minutes on the round's clock:
 * `at` from the start, `after` another event has fired or been skipped, or `on`
 * the first matching entry of the session log (`"asset.opened:teams"`, or a
 * kind alone, `"edit"`).
 */
export type PackEventTime = { at: number } | { after: EventId; minutes: number } | { on: string };

export interface PackEvent {
  id: EventId;
  when: PackEventTime;
  /** Who does it. An `ask` or a `checkpoint` without one is for the lead to say. */
  who?: CastId;
  does: 'say' | 'drop' | 'ask' | 'checkpoint';
  text?: string;
  /** The file a `drop` hands over. */
  assetId?: AssetId;
  /** `auto` fires when it is due; `cue` waits for the lead to fire it. */
  mode: 'auto' | 'cue';
  /** A round that did not have every required event cannot be compared with one that did. */
  required: boolean;
}

/** The container behind a `workspace` surface, for a pack that needs files and a kernel. */
export interface PackWorkspace {
  /** The container image, by a name the host knows. */
  image: string;
  /** Files that are there when the workspace opens: from the pack's folder, to a path in the workspace. */
  files: { path: string; to: string }[];
  /** The AI agent the participant may use. Without one there is no agent. */
  agent?: PackAgent;
  /** What the participants build shows itself in a browser: the port it listens on in the container once somebody runs it. */
  app?: { port: number };
}

export interface PackAgent {
  model: string;
  /** Workspace files that must exist before the agent may do anything but write them. */
  gate?: string[];
}

/**
 * The host's own assistant: it hears the round and does small pieces of work
 * that somebody asks it for, where everybody can see them. It is not the
 * workspace's agent, which belongs to the participant's work.
 */
export interface PackAssistant {
  /**
   * Whether the participant may ask it for work. A pack that does not say so
   * does not allow it: help is part of what a round measures, so it is the same
   * for everyone who plays the pack. The panel may always ask.
   */
  participantMayAsk: boolean;
}

/** A mistake planted in the material. */
export interface PackFlaw {
  id: string;
  title: string;
  where: string;
  what: string;
  /** What is true instead, or what a good participant does about it. */
  answer: string;
}

/** How to judge one competency in this pack. */
export interface PackRubric {
  competencyId: string;
  /** One or two sentences on what a strong answer shows. */
  lookFor: string;
  /** What each rating means, 1 the weakest. */
  anchors: { 1: string; 2: string; 3: string; 4: string };
  /** What to look at. */
  evidence: string[];
  strong: string[];
  weak: string[];
}

/** Something a good participant does that the session log can show, so that a list of them fills in by itself (`checkStandings`). */
export interface PackCheck {
  id: string;
  /** What the list says: "Keeps a core dump before the restart". */
  text: string;
  /** It is done the first time this is seen. */
  done: PackSeen;
  /** What it has to come before. When this is seen first, it is missed. */
  before?: PackSeen;
}

/**
 * What the log shows, one of: a command that was `run`, by a pattern, and one
 * for what it `prints`; a file that was changed, by its path, or by its folder's
 * with a "/" at the end; a fact that was asked for; an asset or a workspace file
 * that was opened; something the participant said, by a pattern.
 */
export type PackSeen = { run: string; prints?: string } | { edits: string } | { asks: FactId } | { opens: string } | { says: string };
