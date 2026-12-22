import type { CastId, EventId, FactId } from './ScenarioPack';
import type { ScenarioState } from './ScenarioState';
import type { SessionLogActor, SessionLogDraft } from './sessionLog';
export type ScenarioCommand = {
    type: 'start';
}
/** Stops the clock of one event, or of the whole round. */
 | {
    type: 'hold';
    eventId: EventId | 'all';
    reason?: string;
}
/** Ends a hold. Without an event it ends the round's own; an event held by itself is released by name. */
 | {
    type: 'release';
    eventId?: EventId | 'all';
}
/** Makes an event happen now, due or not. */
 | {
    type: 'fire';
    eventId: EventId;
}
/** A required event needs a reason. Events that come after a skipped one count from the skip. */
 | {
    type: 'skip';
    eventId: EventId;
    reason?: string;
} | {
    type: 'answer-fact';
    factId: FactId;
}
/** A character says they do not know, in the next of their stored ways. */
 | {
    type: 'deflect';
    castId: CastId;
}
/** Stretches what is left of the round: 1.25 gives a quarter more time. May be set before the start. */
 | {
    type: 'set-pace';
    factor: number;
    reason: string;
} | {
    type: 'end';
};
export type CommandAnswer = {
    ok: true;
    entry: SessionLogDraft;
} | {
    ok: false;
    refusal: string;
};
/** The slowest pace a command may set. Past it the number is a slip, such as 125 for 1.25. */
export declare const MAX_PACE = 10;
/** The entry to append for a command, or the reason it is impossible. */
export declare function commandToEntry(state: ScenarioState, command: ScenarioCommand, actor: SessionLogActor): CommandAnswer;
//# sourceMappingURL=commands.d.ts.map