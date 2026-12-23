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
}
/** Has everyone who has an introduction give it, one after the other. */
 | {
    type: 'introduce';
}
/** Lets a visitor in, due or not. One character is in the room at a time. */
 | {
    type: 'let-in';
    eventId: EventId;
}
/** Puts a visit or a planned line off by this many minutes from now, or from its own minute when that is still to come. */
 | {
    type: 'later';
    eventId: EventId;
    minutes: number;
}
/** Tells whoever is in the room what to press on. They take it as a wish. */
 | {
    type: 'steer';
    eventId?: EventId;
    words: string;
}
/** Whoever is in the room says goodbye and leaves. */
 | {
    type: 'thank';
    eventId?: EventId;
}
/** Whoever has this hand up, or one with this fact, keeps it to themselves. Not for a planned line: that has `later` and `skip`. */
 | {
    type: 'pass';
    factId?: FactId;
    handId?: string;
}
/** Has somebody say the words that are not in the pack. */
 | {
    type: 'let-say';
    handId: string;
}
/** The change a director proposed is not made now. It keeps its own minute. */
 | {
    type: 'pass-change';
    eventId: EventId;
}
/** Ends the groundwork: from here the team may speak. */
 | {
    type: 'bring-in';
}
/** The lead asked a question about something the participant did, or will not. */
 | {
    type: 'ask-decision';
    decisionId: string;
} | {
    type: 'pass-decision';
    decisionId: string;
}
/** "Anyone else?" The host then finds somebody, when no hand is up. */
 | {
    type: 'ask-around';
}
/** Brings a character in to answer questions, with no visit of theirs. The participant may do this too. */
 | {
    type: 'ask-in';
    castId: CastId;
} | {
    type: 'end';
};
/** What the participant may do. Everything else is the lead's. */
export declare const PARTICIPANT_COMMANDS: readonly ScenarioCommand['type'][];
export type CommandAnswer = {
    ok: true;
    entry: SessionLogDraft;
} | {
    ok: false;
    refusal: string;
};
/** The slowest pace a command may set. Past it the number is a slip, such as 125 for 1.25. */
export declare const MAX_PACE = 10;
/** The longest a visit is put off in one go. */
export declare const MAX_LATER_MINUTES = 60;
export declare const MAX_STEER_CHARS = 300;
/** The entry to append for a command, or the reason it is impossible. */
export declare function commandToEntry(state: ScenarioState, command: ScenarioCommand, actor: SessionLogActor): CommandAnswer;
//# sourceMappingURL=commands.d.ts.map