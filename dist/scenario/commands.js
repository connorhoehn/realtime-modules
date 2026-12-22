"use strict";
// What the lead (or the host, firing what is due) can do to a round. A command
// becomes a log entry, or a sentence saying why not that a person can read as it
// is. Commands arrive from a browser, so nothing here trusts their shape.
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_PACE = void 0;
exports.commandToEntry = commandToEntry;
/** The slowest pace a command may set. Past it the number is a slip, such as 125 for 1.25. */
exports.MAX_PACE = 10;
/** The entry to append for a command, or the reason it is impossible. */
function commandToEntry(state, command, actor) {
    const type = command?.type;
    if (typeof type !== 'string' || !Object.hasOwn(COMMANDS, type)) {
        return { ok: false, refusal: `There is no command "${String(type)}". The commands are ${Object.keys(COMMANDS).join(', ')}.` };
    }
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
        return typeof event === 'string' ? event : { kind: 'scenario.event-fired', ref: eventId };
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
    end: () => ({ kind: 'scenario.ended' }),
};
/** An event that can still happen, or why it cannot. */
function openEvent(state, eventId) {
    const event = state.events.find((one) => one.event.id === eventId);
    if (!event)
        return `There is no event "${eventId}" in this pack.`;
    if (event.status === 'fired')
        return `The event "${eventId}" has already happened.`;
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