"use strict";
// What the lead (or the host, firing what is due) can do to a round. A command
// becomes a log entry, or a sentence saying why not that a person can read as it
// is. Commands arrive from a browser, so nothing here trusts their shape.
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_STEER_CHARS = exports.MAX_LATER_MINUTES = exports.MAX_PACE = exports.PARTICIPANT_COMMANDS = void 0;
exports.commandToEntry = commandToEntry;
/** What the participant may do. Everything else is the lead's. */
exports.PARTICIPANT_COMMANDS = ['ask-in'];
/** The slowest pace a command may set. Past it the number is a slip, such as 125 for 1.25. */
exports.MAX_PACE = 10;
/** The longest a visit is put off in one go. */
exports.MAX_LATER_MINUTES = 60;
exports.MAX_STEER_CHARS = 300;
/** The entry to append for a command, or the reason it is impossible. */
function commandToEntry(state, command, actor) {
    const type = command?.type;
    if (typeof type !== 'string' || !Object.hasOwn(COMMANDS, type)) {
        return { ok: false, refusal: `There is no command "${String(type)}". The commands are ${Object.keys(COMMANDS).join(', ')}.` };
    }
    if (actor.kind === 'candidate' && !exports.PARTICIPANT_COMMANDS.includes(command.type))
        return { ok: false, refusal: 'Only the lead can do that.' };
    const run = COMMANDS[command.type];
    const answer = whenPossible(state, command.type) ?? run(state, command);
    return typeof answer === 'string' ? { ok: false, refusal: answer } : { ok: true, entry: { actor, ...answer } };
}
/** Before the start only these make sense; the pace is there because an accommodation is agreed beforehand. */
const BEFORE_THE_START = ['start', 'set-pace'];
function whenPossible(state, type) {
    if (state.status === 'ended')
        return 'The round has ended, so nothing more can happen in it.';
    if (state.status === 'waiting')
        return BEFORE_THE_START.includes(type) ? undefined : 'The round has not started yet.';
    return type === 'start' ? 'The round has already started.' : undefined;
}
const COMMANDS = {
    start: (state) => ({ kind: 'scenario.started', data: { packId: state.packId, version: state.version } }),
    hold: (state, { eventId, reason }) => {
        if (eventId === 'all') {
            if (state.status === 'held')
                return 'The round is already on hold.';
        }
        else {
            const event = openEvent(state, eventId);
            if (typeof event === 'string')
                return event;
            if (event.visit)
                return `"${eventId}" is a visit: it waits for you anyway. Put it off with "later".`;
            if (heldAlone(event))
                return `The event "${eventId}" is already on hold.`;
        }
        return { kind: 'scenario.event-held', ref: eventId, ...because(reason) };
    },
    release: (state, { eventId = 'all' }) => {
        if (eventId === 'all') {
            if (state.status === 'held')
                return { kind: 'scenario.event-released', ref: 'all' };
            const alone = state.events.filter(heldAlone).map(({ event }) => `"${event.id}"`);
            if (alone.length === 0)
                return 'Nothing is on hold.';
            return `The round is not on hold. ${alone.join(' and ')} ${alone.length === 1 ? 'is' : 'are'} held alone; release ${alone.length === 1 ? 'it' : 'each'} by name.`;
        }
        const event = openEvent(state, eventId);
        if (typeof event === 'string')
            return event;
        if (heldAlone(event))
            return { kind: 'scenario.event-released', ref: eventId };
        return `The event "${eventId}" is not on hold by itself${state.status === 'held' ? '; the whole round is' : ''}.`;
    },
    fire: (state, { eventId }) => {
        const event = openEvent(state, eventId);
        if (typeof event === 'string')
            return event;
        return event.visit ? `"${eventId}" is a visit: let them in with "let-in".` : { kind: 'scenario.event-fired', ref: eventId };
    },
    skip: (state, { eventId, reason }) => {
        const event = openEvent(state, eventId);
        if (typeof event === 'string')
            return event;
        if (event.event.required && !given(reason)) {
            return `The event "${eventId}" is required, and skipping it means this round cannot be compared with others. Say why.`;
        }
        return { kind: 'scenario.event-skipped', ref: eventId, ...because(reason) };
    },
    'answer-fact': (state, { factId }) => (state.facts.some((fact) => fact.factId === factId)
        ? { kind: 'scenario.fact-answered', ref: factId }
        : `There is no fact "${factId}" in this pack.`),
    deflect: (state, { castId }) => {
        const member = state.cast.find((one) => one.castId === castId);
        if (!member)
            return `There is no "${castId}" in the cast.`;
        if (member.nextDeflection === undefined)
            return `The pack gives "${castId}" no way to say they do not know.`;
        return { kind: 'scenario.fact-deflected', ref: castId, data: { index: member.nextDeflection } };
    },
    'set-pace': (_state, { factor, reason }) => {
        if (typeof factor !== 'number' || !(factor > 0) || factor > exports.MAX_PACE) {
            return `The pace must be a number above 0 and at most ${exports.MAX_PACE}: 1.25 gives a quarter more time.`;
        }
        if (!given(reason))
            return 'Say why the pace changes. The report shows the reason.';
        return { kind: 'scenario.pace', data: { factor, reason: reason.trim() } };
    },
    introduce: (state) => {
        if (state.introductions.length === 0)
            return 'Nobody in this pack has an introduction.';
        if (state.introduced)
            return 'The team has been introduced already.';
        return occupied(state) ?? { kind: 'cast.introduced' };
    },
    'let-in': (state, { eventId }) => {
        const event = openVisit(state, eventId);
        if (typeof event === 'string')
            return event;
        const { who, visit } = event.event;
        if (visit?.needs === 'release' && !state.releases.some(({ ok }) => ok))
            return `${nameOf(state, who)} comes because of a release, and none has run yet.`;
        return occupied(state) ?? { kind: 'cast.joined', ref: who, data: { eventId } };
    },
    later: (state, { eventId, minutes }) => {
        const event = openEvent(state, eventId);
        if (typeof event === 'string')
            return event;
        if (typeof minutes !== 'number' || !(minutes > 0) || minutes > exports.MAX_LATER_MINUTES)
            return `Say how many minutes later: more than 0, and at most ${exports.MAX_LATER_MINUTES}.`;
        return { kind: 'scenario.event-later', ref: eventId, data: { minutes } };
    },
    steer: (state, { eventId, words }) => {
        const here = visitor(state, eventId);
        if (typeof here === 'string')
            return here;
        if (!given(words))
            return `Say what ${nameOf(state, here.castId)} should do.`;
        if (words.trim().length > exports.MAX_STEER_CHARS)
            return `Keep it to ${exports.MAX_STEER_CHARS} characters.`;
        return { kind: 'scenario.steered', ref: here.castId, data: { ...about(here), words: words.trim() } };
    },
    thank: (state, { eventId }) => {
        const here = visitor(state, eventId);
        if (typeof here === 'string')
            return here;
        if (here.thanked)
            return `${nameOf(state, here.castId)} is on the way out already.`;
        return { kind: 'scenario.thanked', ref: here.castId, data: about(here) };
    },
    pass: (state, { factId, handId }) => {
        const hand = state.hands.find((one) => one.why !== 'planned' && (handId === undefined ? factId !== undefined && one.factId === factId : one.id === handId));
        if (!hand)
            return 'Nobody has a hand up with that any more.';
        return { kind: 'cast.passed', ref: hand.castId, data: handId === undefined ? { factId } : { hand: hand.id } };
    },
    'let-say': (state, { handId }) => {
        const hand = state.hands.find((one) => one.id === handId);
        if (!hand)
            return 'Nobody has a hand up with that any more.';
        if (hand.eventId !== undefined || hand.factId !== undefined)
            return 'These are words of the pack: use "fire" or "answer-fact".';
        return occupied(state) ?? { kind: 'cast.said', ref: hand.castId, data: { hand: hand.id, text: hand.text, from: 'model' } };
    },
    'pass-change': (state, { eventId }) => (state.events.some(({ event, offered }) => event.id === eventId && offered)
        ? { kind: 'scenario.change-passed', ref: eventId }
        : 'Nobody proposes that change any more.'),
    'bring-in': ({ groundwork }) => {
        if (!groundwork)
            return 'This round has no groundwork.';
        return groundwork.over ? 'The groundwork is over already.' : { kind: 'scenario.groundwork-over' };
    },
    'ask-decision': (state, { decisionId }) => decided(state, decisionId, 'scenario.decision-asked'),
    'pass-decision': (state, { decisionId }) => decided(state, decisionId, 'scenario.decision-passed'),
    'ask-around': (state) => (state.groundwork && !state.groundwork.over
        ? 'The team is not in yet. Bring them in first.'
        : { kind: 'scenario.asked-around', data: { found: state.hands.length > 0 } }),
    'ask-in': (state, { castId }) => {
        if (!state.cast.some((one) => one.castId === castId))
            return `There is no "${castId}" in the cast.`;
        return occupied(state) ?? { kind: 'cast.joined', ref: castId, data: {} };
    },
    end: () => ({ kind: 'scenario.ended' }),
};
function decided(state, id, kind) {
    const decision = state.decisions.find((one) => one.id === id);
    if (!decision)
        return `There is no question "${id}".`;
    return decision.status === 'open' ? { kind, ref: id } : `The question "${id}" was ${decision.status === 'asked' ? 'asked' : 'put aside'} already.`;
}
function nameOf(state, castId) {
    return state.cast.find((one) => one.castId === castId)?.name ?? 'Somebody';
}
/** Why nobody can come in now, when somebody is in the room. */
function occupied(state) {
    const { here } = state;
    if (!here)
        return undefined;
    return here.why === 'introduction' ? 'The team is still being introduced.' : `${nameOf(state, here.castId)} is in the room. One at a time: thank them first.`;
}
/** Whoever is in the room and can be talked to, or why nobody can. */
function visitor(state, eventId) {
    const { here } = state;
    if (!here)
        return 'Nobody is visiting now.';
    if (here.why === 'introduction')
        return 'The team is still being introduced.';
    if (eventId !== undefined && here.eventId !== eventId)
        return `${nameOf(state, here.castId)} is in the room, and not for "${eventId}".`;
    return here;
}
const about = ({ eventId }) => (eventId === undefined ? {} : { eventId });
/** A visit that can still happen, or why it cannot. */
function openVisit(state, eventId) {
    const event = openEvent(state, eventId);
    if (typeof event === 'string')
        return event;
    return event.visit ? event : `"${eventId}" is not a visit.`;
}
/** An event that can still happen, or why it cannot. */
function openEvent(state, eventId) {
    const event = state.events.find((one) => one.event.id === eventId);
    if (!event)
        return `There is no event "${eventId}" in this pack.`;
    if (event.status === 'fired' || event.status === 'left')
        return `The event "${eventId}" has already happened.`;
    if (event.status === 'in')
        return `${nameOf(state, event.event.who)} is in the room for "${eventId}" now.`;
    if (event.status === 'skipped')
        return `The event "${eventId}" was skipped.`;
    return event;
}
function heldAlone({ holds }) {
    const last = holds.at(-1);
    return last !== undefined && last.to === undefined;
}
function given(reason) {
    return typeof reason === 'string' && reason.trim() !== '';
}
function because(reason) {
    return given(reason) ? { data: { reason: reason.trim() } } : {};
}
//# sourceMappingURL=commands.js.map