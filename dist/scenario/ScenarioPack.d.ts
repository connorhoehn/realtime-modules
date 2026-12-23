/** A tab of the room a pack uses (`pad`, `sheet`, `workspace`). The host decides which names exist. */
export type SurfaceId = string;
export type CastId = string;
export type EventId = string;
export type FactId = string;
export type AssetId = string;
export type StageId = string;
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
    /** What the participant does before anybody else speaks. Every time in `events` then counts from its end. */
    groundwork?: PackGroundwork;
    /** The round's parts in order, for the panel's run sheet. Nothing happens because of a stage. */
    stages?: PackStage[];
    workspace?: PackWorkspace;
    /** What the participant can release, and how it is tried. Without one there is nothing to release. */
    release?: PackRelease;
    /** The assistant that is in the round with everybody, when the host has one. */
    assistant?: PackAssistant;
    /** What only the panel may see. `participantView` never reads it. */
    panelOnly: {
        flaws: PackFlaw[];
        rubric: PackRubric[];
        checks?: PackCheck[];
        decisions?: PackDecision[];
    };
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
    voice: {
        speaker: string;
        instruct?: string;
        live?: PackLiveVoice;
    };
    /** Who they are and what they do, in one sentence, for when the team is introduced. */
    intro?: string;
    /** Stored ways of saying "I don't know that", used in turn. Whoever holds a fact needs at least one. */
    deflections: string[];
}
/** The voice for words nobody recorded beforehand. */
export interface PackLiveVoice {
    /** A voice the host's speech service has. */
    voice: string;
    /** How it should sound. */
    style?: string;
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
 * `at` from the start, or from the end of the groundwork when the pack has one, `after` another event has fired or been skipped, or `on`
 * the first matching entry of the session log (`"asset.opened:teams"`, or a
 * kind alone, `"edit"`).
 */
export type PackEventTime = {
    at: number;
} | {
    after: EventId;
    minutes: number;
} | {
    on: string;
};
export interface PackEvent {
    id: EventId;
    when: PackEventTime;
    /** Who does it. An `ask` or a `checkpoint` without one is for the lead to say. */
    who?: CastId;
    does: 'say' | 'drop' | 'ask' | 'checkpoint' | 'visit' | 'change';
    text?: string;
    /** The file a `drop` hands over. */
    assetId?: AssetId;
    /** The shell command a `change` runs in the workspace. Panel only. */
    run?: string;
    /** `auto` fires when it is due; `cue` waits for the lead to fire it. */
    mode: 'auto' | 'cue';
    /** A round that did not have every required event cannot be compared with one that did. */
    required: boolean;
    /** Why somebody comes in and what they have to raise. Only for a `visit`, and the panel's alone. */
    visit?: PackVisit;
}
/**
 * A character joins the round, raises a few points, answers what they are asked
 * and leaves. It is always a `cue`: when it is due it waits until the lead lets
 * them in. The points are the same for everyone who plays the pack. The words
 * may be written as they are needed; the stored ones are for when they are not.
 */
export interface PackVisit {
    /** What the panel calls it: "Arun tried it". */
    title: string;
    /** Why they want to join, in one line. */
    reason: string;
    /** `release`: they come because of a release, so not before one has run. Its result is what they know. */
    needs?: 'release';
    /** The stage it belongs to. Without one it is the stage its minute falls in. */
    stage?: StageId;
    /** The stored first line. */
    opens: string;
    /** What must be said or asked, in order. */
    points: PackPoint[];
    /** The stored last line. */
    closes: string;
    /** They leave after this many lines, whatever was raised. */
    maxLines: number;
}
export interface PackPoint {
    id: string;
    /** What the panel's lists call it, in a few words. Without one they show `point`. */
    title?: string;
    /** What has to come across. */
    point: string;
    /** Stored words that do it. */
    stored: string;
    /** What a release really did says it better: its headline, or one of its emails read out. `stored` is for when there is none. */
    release?: 'headline' | 'example';
}
/**
 * The quiet beginning: the participant reads, runs and says what they think
 * before the team comes in. It is over when every step is done, when the lead
 * brings the team in, or by the clock.
 */
export interface PackGroundwork {
    /** What the lead says to begin with. */
    says: string;
    /** The round's minute it is over at the latest. */
    atMost: number;
    /** The participant's own list, in order. */
    steps: PackGroundworkStep[];
}
export interface PackGroundworkStep {
    id: string;
    /** What the participant reads: "Make it crash". */
    text: string;
    /** What shows that it was done. Panel only. */
    done: PackSeen;
}
export interface PackStage {
    id: StageId;
    title: string;
    /** The minute it is planned to begin. */
    at: number;
}
/** What the participant releases, and the check it is put through where they cannot see it. */
export interface PackRelease {
    /** The workspace file that is released. */
    file: string;
    /** The function it must define. */
    provides: string;
    /** What the participant is told about it, in one sentence. */
    says: string;
    /** The script that tries a release, in the pack's folder. Panel only. */
    check: string;
    /** The files the script reads, in the pack's folder. Panel only. */
    on: string[];
    /** How long the check may take. */
    seconds: number;
}
/** The container behind a `workspace` surface, for a pack that needs files and a kernel. */
export interface PackWorkspace {
    /** The container image, by a name the host knows. */
    image: string;
    /** Files that are there when the workspace opens: from the pack's folder, to a path in the workspace. */
    files: {
        path: string;
        to: string;
    }[];
    /** The AI agent the participant may use. Without one there is no agent. */
    agent?: PackAgent;
    /** What the participants build shows itself in a browser: the port it listens on in the container once somebody runs it. */
    app?: {
        port: number;
    };
    /** A shell command that is run when the files are there, and again when the container has been stopped: what is already running, or already broken, when the participants come in. */
    start?: string;
    /** What the workspace opens in. Without it, the host's own choice: its files, or the first notebook. */
    opens?: 'terminal';
    /** What can be run with one press. */
    runs?: PackRun[];
}
/** A command of the pack's own that the participant and the panel can run from the room. */
export interface PackRun {
    id: string;
    title: string;
    /** A shell command, run in the workspace. */
    command: string;
    /** How long it may take. Without it, the host's own limit. */
    seconds?: number;
}
export interface PackAgent {
    model: string;
    /** Workspace files that must exist before the agent may do anything but write them. */
    gate?: string[];
    /**
     * Or the work comes in steps before any code, each a file: the agent drafts the open one, a person accepts it as it reads,
     * and the agent writes other files and runs things only when every step is accepted. A pack has `gate` or `steps`.
     */
    steps?: PackAgentStep[];
}
/** One step of a workspace that asks for its work in steps before code. */
export interface PackAgentStep {
    /** The step's file, a path in the workspace. */
    file: string;
    /** One or two words for the people in the round: "Intent", "Plan". */
    title: string;
    /** The people write this one themselves, and the agent may not. Without it the agent drafts the file. */
    by?: 'person';
    /** The file is a checklist ("- [ ] …"). Ticking a box leaves it accepted. At most one step. */
    tasks?: boolean;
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
    anchors: {
        1: string;
        2: string;
        3: string;
        4: string;
    };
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
/** A question about something the participant just did, for the lead to ask: why this, and what else they thought of. */
export interface PackDecision {
    id: string;
    /** It comes up the first time this is seen. */
    when: PackSeen;
    /** The question, in the lead's words. */
    ask: string;
    /** What the answer is evidence for. */
    competencyId: string;
}
/**
 * What the log shows, one of: a command that was `run`, by a pattern, and one
 * for what it `prints`; a file that was changed, by its path, or by its folder's
 * with a "/" at the end, by anybody or only `by` one of them; a fact that was asked for; an asset or a workspace file
 * that was opened; something the participant said, by a pattern; a step before code that was accepted, by its file
 * (`PackAgent.steps`), whoever accepted it.
 */
export type PackSeen = {
    run: string;
    prints?: string;
} | {
    edits: string;
    by?: 'participant' | 'agent';
} | {
    asks: FactId;
} | {
    opens: string;
} | {
    says: string;
} | {
    accepts: string;
};
//# sourceMappingURL=ScenarioPack.d.ts.map