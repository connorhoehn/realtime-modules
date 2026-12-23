export type SessionLogActorKind = 'candidate' | 'panel' | 'agent' | 'milo' | 'cast' | 'system';
export interface SessionLogActor {
    /** `candidate` is the participant, whatever the round is for. */
    kind: SessionLogActorKind;
    id: string;
}
export interface SessionLogEntry {
    /** The entry's place in the log, given by the store. Two entries with one `seq` are the same entry. */
    seq: number;
    /** When it happened, in milliseconds since 1970. */
    at: number;
    actor: SessionLogActor;
    /** One of `SESSION_LOG_KINDS`, or a kind of the host's own, which the engine passes over. */
    kind: string;
    ref?: string;
    data?: Record<string, unknown>;
}
/** An entry before the store has given it its place and its time. */
export type SessionLogDraft = Omit<SessionLogEntry, 'seq' | 'at'>;
/**
 * Every kind the engine knows, and what its `ref` names. A trigger may use any
 * of them, and `validatePack` checks the ones that name a part of the pack.
 * `place` is the host's own name for where it happened: a file, a cell, a surface.
 * `agent-step` is the file of one of the steps the pack's agent works in.
 */
export declare const SESSION_LOG_KINDS: {
    readonly 'scenario.started': "nothing";
    readonly 'scenario.event-fired': "event";
    readonly 'scenario.event-held': "event";
    readonly 'scenario.event-released': "event";
    readonly 'scenario.event-skipped': "event";
    readonly 'scenario.fact-answered': "fact";
    readonly 'scenario.fact-deflected': "cast";
    readonly 'scenario.pace': "nothing";
    readonly 'scenario.event-later': "event";
    readonly 'scenario.steered': "cast";
    readonly 'scenario.thanked': "cast";
    readonly 'scenario.ended': "nothing";
    readonly 'cast.introduced': "nothing";
    readonly 'cast.joined': "cast";
    readonly 'cast.said': "cast";
    readonly 'cast.left': "cast";
    readonly 'cast.hand': "cast";
    readonly 'cast.passed': "cast";
    readonly 'scenario.asked-around': "nothing";
    readonly 'scenario.step-done': "step";
    readonly 'scenario.groundwork-over': "nothing";
    readonly 'scenario.decision-raised': "decision";
    readonly 'scenario.decision-asked': "decision";
    readonly 'scenario.decision-passed': "decision";
    readonly 'scenario.change-offered': "event";
    readonly 'scenario.change-passed': "event";
    readonly 'release.made': "nothing";
    readonly 'release.ran': "nothing";
    readonly 'asset.opened': "asset";
    readonly focus: "place";
    readonly edit: "place";
    readonly run: "place";
    readonly 'agent.prompt': "place";
    readonly 'agent.action': "place";
    readonly 'agent.result': "place";
    /** A step before code was accepted as its file read, or opened again (`data.action`). */
    readonly 'agent.step': "agent-step";
    readonly 'milo.action': "place";
};
export type SessionLogKind = keyof typeof SESSION_LOG_KINDS;
export declare function isSessionLogKind(kind: string): kind is SessionLogKind;
export interface SessionLogTrigger {
    kind: string;
    ref?: string;
}
/** `"asset.opened:teams"` as `{ kind, ref }`. Everything after the first colon is the ref, so a ref may hold colons. */
export declare function parseTrigger(on: string): SessionLogTrigger;
/**
 * Whether an entry sets a trigger off. The panel opening a file to look at it
 * is not the participant opening it, so what the panel does in the room never
 * counts; its commands to the round (`scenario.*`) and to the cast (`cast.*`) do,
 * and so does a step it accepts: that is a decision about the work, whoever makes it.
 */
export declare function matchesTrigger(trigger: SessionLogTrigger, entry: SessionLogDraft): boolean;
//# sourceMappingURL=sessionLog.d.ts.map