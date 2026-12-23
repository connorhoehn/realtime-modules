import type { CastId, EventId, FactId, PackEvent, PackStage } from './ScenarioPack';
import type { ReleaseResult } from './releaseResult';
import type { SessionLogActor } from './sessionLog';
export type ScenarioStatus = 'waiting' | 'running' | 'held' | 'ended';
/**
 * A visit has words of its own: it is `waiting` when it is due and the lead has
 * not let them in, `in` while they are in the room, and then `left`. The other
 * events are `due`, `held` or `fired`. Both can be `pending` or `skipped`.
 */
export type ScenarioEventStatus = 'pending' | 'due' | 'held' | 'fired' | 'skipped' | 'waiting' | 'in' | 'left';
/** One log entry that changed the round: when, by whom, and why. */
export interface ScenarioMoment {
    /** The entry's place in the log. A server that fires an event acts on it only when this is its own entry's `seq`. */
    seq: number;
    at: number;
    minute: number;
    by: SessionLogActor;
    reason?: string;
}
export interface ScenarioHold {
    from: ScenarioMoment;
    /** Missing while the hold is still on. */
    to?: ScenarioMoment;
    /** How long it lasted, or has lasted so far, by the time of day. */
    minutes: number;
}
export interface ScenarioEventState {
    event: PackEvent;
    status: ScenarioEventStatus;
    /** The minute the pack set for it, before any hold. Missing until what it waits for has happened. */
    plannedMinute?: number;
    /**
     * The minute it comes due, with its own holds counted. While it waits for
     * another event this is the minute expected if nothing else moves; missing
     * when nobody can say, because its trigger has not been seen.
     */
    dueMinute?: number;
    /** Holds on this event alone. A hold on the whole round is in `ScenarioState.holds`. */
    holds: ScenarioHold[];
    /** When it fired or was skipped. For a visit, when they were let in. */
    settled?: ScenarioMoment;
    /** Only for a visit. */
    visit?: ScenarioVisitState;
    /** A director proposed to make this change now, and the lead has not said. */
    offered?: {
        by: string;
        set: ScenarioMoment;
    };
}
export interface ScenarioVisitState {
    /** In the pack's order. */
    points: {
        id: string;
        made?: ScenarioMoment;
    }[];
    /** How many lines they have said. */
    lines: number;
    /** The last time the lead put it off, by how many minutes. */
    later?: {
        minutes: number;
        set: ScenarioMoment;
    };
    left?: ScenarioMoment;
}
/** Why somebody is in the room: a visit of the pack, the participant (or the lead) asked for them, or the team is introduced. */
export type ScenarioPresenceReason = 'visit' | 'asked' | 'introduction';
/** Who is in the room now. One character at a time. */
export interface ScenarioPresence {
    castId: CastId;
    why: ScenarioPresenceReason;
    /** The visit they are here for. */
    eventId?: EventId;
    since: ScenarioMoment;
    /** The lead thanked them: they say goodbye and leave. */
    thanked?: ScenarioMoment;
}
/** Something a character said while they were in the room. */
export interface ScenarioCastLine {
    castId: CastId;
    why: ScenarioPresenceReason;
    eventId?: EventId;
    text: string;
    /** The visit's points this line made. */
    points: string[];
    /** Written for this moment, or the pack's own words. */
    from: 'model' | 'stored';
    said: ScenarioMoment;
}
/** Why somebody wants to speak: the participant asked something they know, their planned line is due, or the lead asked whether anyone else has something. */
export type ScenarioHandReason = 'asked' | 'planned' | 'more';
/** Somebody who wants to say something, and what. The lead lets them in with `fire`, `answer-fact` or `let-say`. Never shown to the participant. */
export interface ScenarioHand {
    /** `event:<id>`, `fact:<id>`, or `own:<seq>` for words that are not in the pack. */
    id: string;
    castId: CastId;
    /** The words they will say. Missing for a planned line that only hands over a file. */
    text?: string;
    why: ScenarioHandReason;
    /** What the participant asked. */
    question?: string;
    eventId?: EventId;
    factId?: FactId;
    /** The round's minute it went up. */
    upMinute: number;
    /** It waits for the lead, however long that takes. What a director proposed always does. */
    waits: boolean;
    /** The director that proposed it. */
    by?: string;
}
/** The last time the lead asked whether anyone else has something to say. */
export interface ScenarioAskedAround {
    set: ScenarioMoment;
    /** Whether somebody had. */
    found: boolean;
}
/** What the lead wants a character to do. Never shown to the participant. */
export interface ScenarioSteer {
    castId: CastId;
    eventId?: EventId;
    words: string;
    given: ScenarioMoment;
}
export interface ScenarioIntroduction {
    castId: CastId;
    said?: ScenarioMoment;
}
/** One version the participant released, and what came of trying it. */
export interface ScenarioRelease {
    version: number;
    file: string;
    sha: string;
    made: ScenarioMoment;
    ran?: ScenarioMoment;
    /** Whether it started and the check could finish. Missing until it ran. */
    ok?: boolean;
    /** Panel only. */
    result?: ReleaseResult;
    /** Why it did not start, in one line. */
    problem?: string;
}
/** `now` follows the clock, and waits while somebody of an earlier stage is waiting or in the room. */
export type ScenarioStageStatus = 'ahead' | 'now' | 'past';
export interface ScenarioStageState {
    stage: PackStage;
    status: ScenarioStageStatus;
    /** The visits that belong to it. */
    visits: EventId[];
}
export interface ScenarioFactState {
    factId: FactId;
    /** The first time it was told. */
    answered?: ScenarioMoment;
}
export interface ScenarioCastState {
    castId: CastId;
    name: string;
    /** Which of the member's `deflections` is said next. Missing when the member has none. */
    nextDeflection?: number;
}
/** A time somebody was asked what they do not know, and said so. */
export interface ScenarioDeflection {
    castId: CastId;
    /** Which of the member's `deflections` was said. */
    index: number;
    said: ScenarioMoment;
}
export interface ScenarioPace {
    /** 1.25 gives a quarter more time: each minute of the pack takes 1.25 minutes by the time of day. */
    factor: number;
    set: ScenarioMoment;
}
export interface ScenarioClock {
    /** The round's minute at `at`. It may pass the pack's `minutes`: only a person ends a round. */
    minute: number;
    /** The moment this state describes. With `running` and `pace` a page can keep its own clock moving between reads. */
    at: number;
    running: boolean;
    pace: number;
    startedAt?: number;
    endedAt?: number;
}
/** The quiet beginning: until it is `over` no line of the pack is due and nobody raises a hand. */
export interface ScenarioGroundwork {
    /** In the pack's order. A step may still be done after it is over. */
    steps: {
        id: string;
        text: string;
        done?: ScenarioMoment;
    }[];
    /** The round's minute it is over at the latest. */
    atMost: number;
    /** The minute it ended, and what ended it. */
    over?: {
        minute: number;
        by: 'steps' | 'lead' | 'time';
    };
}
/** A question about something the participant did. */
export interface ScenarioDecision {
    /** The pack's id, or the host's own for a question that is not in the pack. */
    id: string;
    ask: string;
    raised: ScenarioMoment;
    /** The entry it is about, by its `seq`. */
    because?: number;
    /** The director that proposed it. */
    by?: string;
    status: 'open' | 'asked' | 'passed';
    /** When the lead asked it or put it aside. */
    settled?: ScenarioMoment;
}
export interface ScenarioState {
    packId: string;
    version: string;
    /** The planned length, in round minutes. */
    minutes: number;
    status: ScenarioStatus;
    clock: ScenarioClock;
    /** In the pack's order. */
    events: ScenarioEventState[];
    facts: ScenarioFactState[];
    cast: ScenarioCastState[];
    /** In the order they were said. */
    deflections: ScenarioDeflection[];
    /** Missing when the pack has none. */
    groundwork?: ScenarioGroundwork;
    /** In the order they came up. */
    decisions: ScenarioDecision[];
    /** In the pack's order; empty when the pack has no stages. */
    stages: ScenarioStageState[];
    /** When the lead had the team introduced. */
    introduced?: ScenarioMoment;
    /** Everyone who has something to say about themselves, in the pack's order. */
    introductions: ScenarioIntroduction[];
    here?: ScenarioPresence;
    /** What visitors said, in order, and words of a director's that the lead let somebody say. Lines of the pack's other events are not here. */
    said: ScenarioCastLine[];
    steers: ScenarioSteer[];
    /** Who wants to speak: an answer first, then the planned lines, the longest due first. Empty unless the round is running. */
    hands: ScenarioHand[];
    askedAround?: ScenarioAskedAround;
    /** In the order they were made. */
    releases: ScenarioRelease[];
    /** Holds on the whole round. */
    holds: ScenarioHold[];
    paces: ScenarioPace[];
}
//# sourceMappingURL=ScenarioState.d.ts.map