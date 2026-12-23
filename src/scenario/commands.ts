// What the lead (or the host, firing what is due) can do to a round. A command
// becomes a log entry, or a sentence saying why not that a person can read as it
// is. Commands arrive from a browser, so nothing here trusts their shape.

import type { CastId, EventId, FactId } from './ScenarioPack';
import type { ScenarioEventState, ScenarioPresence, ScenarioState } from './ScenarioState';
import type { SessionLogActor, SessionLogDraft, SessionLogKind } from './sessionLog';

export type ScenarioCommand =
  | { type: 'start' }
  /** Stops the clock of one event, or of the whole round. */
  | { type: 'hold'; eventId: EventId | 'all'; reason?: string }
  /** Ends a hold. Without an event it ends the round's own; an event held by itself is released by name. */
  | { type: 'release'; eventId?: EventId | 'all' }
  /** Makes an event happen now, due or not. */
  | { type: 'fire'; eventId: EventId }
  /** A required event needs a reason. Events that come after a skipped one count from the skip. */
  | { type: 'skip'; eventId: EventId; reason?: string }
  | { type: 'answer-fact'; factId: FactId }
  /** A character says they do not know, in the next of their stored ways. */
  | { type: 'deflect'; castId: CastId }
  /** Stretches what is left of the round: 1.25 gives a quarter more time. May be set before the start. */
  | { type: 'set-pace'; factor: number; reason: string }
  /** Has everyone who has an introduction give it, one after the other. */
  | { type: 'introduce' }
  /** Lets a visitor in, due or not. One character is in the room at a time. */
  | { type: 'let-in'; eventId: EventId }
  /** Puts a visit or a planned line off by this many minutes from now, or from its own minute when that is still to come. */
  | { type: 'later'; eventId: EventId; minutes: number }
  /** Tells whoever is in the room what to press on. They take it as a wish. */
  | { type: 'steer'; eventId?: EventId; words: string }
  /** Whoever is in the room says goodbye and leaves. */
  | { type: 'thank'; eventId?: EventId }
  /** Whoever has this hand up, or one with this fact, keeps it to themselves. Not for a planned line: that has `later` and `skip`. */
  | { type: 'pass'; factId?: FactId; handId?: string }
  /** Has somebody say the words that are not in the pack. */
  | { type: 'let-say'; handId: string }
  /** The change a director proposed is not made now. It keeps its own minute. */
  | { type: 'pass-change'; eventId: EventId }
  /** Ends the groundwork: from here the team may speak. */
  | { type: 'bring-in' }
  /** The lead asked a question about something the participant did, or will not. */
  | { type: 'ask-decision'; decisionId: string }
  | { type: 'pass-decision'; decisionId: string }
  /** "Anyone else?" The host then finds somebody, when no hand is up. */
  | { type: 'ask-around' }
  /** Brings a character in to answer questions, with no visit of theirs. The participant may do this too. */
  | { type: 'ask-in'; castId: CastId }
  | { type: 'end' };

/** What the participant may do. Everything else is the lead's. */
export const PARTICIPANT_COMMANDS: readonly ScenarioCommand['type'][] = ['ask-in'];

export type CommandAnswer = { ok: true; entry: SessionLogDraft } | { ok: false; refusal: string };

/** The slowest pace a command may set. Past it the number is a slip, such as 125 for 1.25. */
export const MAX_PACE = 10;
/** The longest a visit is put off in one go. */
export const MAX_LATER_MINUTES = 60;
export const MAX_STEER_CHARS = 300;

/** The entry to append for a command, or the reason it is impossible. */
export function commandToEntry(state: ScenarioState, command: ScenarioCommand, actor: SessionLogActor): CommandAnswer {
  const type: unknown = command?.type;
  if (typeof type !== 'string' || !Object.hasOwn(COMMANDS, type)) {
    return { ok: false, refusal: `There is no command "${String(type)}". The commands are ${Object.keys(COMMANDS).join(', ')}.` };
  }
  if (actor.kind === 'candidate' && !PARTICIPANT_COMMANDS.includes(command.type)) return { ok: false, refusal: 'Only the lead can do that.' };
  const run = COMMANDS[command.type] as (state: ScenarioState, command: ScenarioCommand) => Entry | string;
  const answer = whenPossible(state, command.type) ?? run(state, command);
  return typeof answer === 'string' ? { ok: false, refusal: answer } : { ok: true, entry: { actor, ...answer } };
}

type Entry = { kind: SessionLogKind; ref?: string; data?: Record<string, unknown> };

type Commands = {
  /** The entry, or the refusal as text. */
  [T in ScenarioCommand['type']]: (state: ScenarioState, command: Extract<ScenarioCommand, { type: T }>) => Entry | string;
};

/** Before the start only these make sense; the pace is there because an accommodation is agreed beforehand. */
const BEFORE_THE_START: ScenarioCommand['type'][] = ['start', 'set-pace'];

function whenPossible(state: ScenarioState, type: ScenarioCommand['type']): string | undefined {
  if (state.status === 'ended') return 'The round has ended, so nothing more can happen in it.';
  if (state.status === 'waiting') return BEFORE_THE_START.includes(type) ? undefined : 'The round has not started yet.';
  return type === 'start' ? 'The round has already started.' : undefined;
}

const COMMANDS: Commands = {
  start: (state) => ({ kind: 'scenario.started', data: { packId: state.packId, version: state.version } }),

  hold: (state, { eventId, reason }) => {
    if (eventId === 'all') {
      if (state.status === 'held') return 'The round is already on hold.';
    } else {
      const event = openEvent(state, eventId);
      if (typeof event === 'string') return event;
      if (event.visit) return `"${eventId}" is a visit: it waits for you anyway. Put it off with "later".`;
      if (heldAlone(event)) return `The event "${eventId}" is already on hold.`;
    }
    return { kind: 'scenario.event-held', ref: eventId, ...because(reason) };
  },

  release: (state, { eventId = 'all' }) => {
    if (eventId === 'all') {
      if (state.status === 'held') return { kind: 'scenario.event-released', ref: 'all' };
      const alone = state.events.filter(heldAlone).map(({ event }) => `"${event.id}"`);
      if (alone.length === 0) return 'Nothing is on hold.';
      return `The round is not on hold. ${alone.join(' and ')} ${alone.length === 1 ? 'is' : 'are'} held alone; release ${alone.length === 1 ? 'it' : 'each'} by name.`;
    }
    const event = openEvent(state, eventId);
    if (typeof event === 'string') return event;
    if (heldAlone(event)) return { kind: 'scenario.event-released', ref: eventId };
    return `The event "${eventId}" is not on hold by itself${state.status === 'held' ? '; the whole round is' : ''}.`;
  },

  fire: (state, { eventId }) => {
    const event = openEvent(state, eventId);
    if (typeof event === 'string') return event;
    return event.visit ? `"${eventId}" is a visit: let them in with "let-in".` : { kind: 'scenario.event-fired', ref: eventId };
  },

  skip: (state, { eventId, reason }) => {
    const event = openEvent(state, eventId);
    if (typeof event === 'string') return event;
    if (event.event.required && !given(reason)) {
      return `The event "${eventId}" is required, and skipping it means this round cannot be compared with others. Say why.`;
    }
    return { kind: 'scenario.event-skipped', ref: eventId, ...because(reason) };
  },

  'answer-fact': (state, { factId }) => (
    state.facts.some((fact) => fact.factId === factId)
      ? { kind: 'scenario.fact-answered', ref: factId }
      : `There is no fact "${factId}" in this pack.`
  ),

  deflect: (state, { castId }) => {
    const member = state.cast.find((one) => one.castId === castId);
    if (!member) return `There is no "${castId}" in the cast.`;
    if (member.nextDeflection === undefined) return `The pack gives "${castId}" no way to say they do not know.`;
    return { kind: 'scenario.fact-deflected', ref: castId, data: { index: member.nextDeflection } };
  },

  'set-pace': (_state, { factor, reason }) => {
    if (typeof factor !== 'number' || !(factor > 0) || factor > MAX_PACE) {
      return `The pace must be a number above 0 and at most ${MAX_PACE}: 1.25 gives a quarter more time.`;
    }
    if (!given(reason)) return 'Say why the pace changes. The report shows the reason.';
    return { kind: 'scenario.pace', data: { factor, reason: reason.trim() } };
  },

  introduce: (state) => {
    if (state.introductions.length === 0) return 'Nobody in this pack has an introduction.';
    if (state.introduced) return 'The team has been introduced already.';
    return occupied(state) ?? { kind: 'cast.introduced' };
  },

  'let-in': (state, { eventId }) => {
    const event = openVisit(state, eventId);
    if (typeof event === 'string') return event;
    const { who, visit } = event.event;
    if (visit?.needs === 'release' && !state.releases.some(({ ok }) => ok)) return `${nameOf(state, who)} comes because of a release, and none has run yet.`;
    return occupied(state) ?? { kind: 'cast.joined', ref: who, data: { eventId } };
  },

  later: (state, { eventId, minutes }) => {
    const event = openEvent(state, eventId);
    if (typeof event === 'string') return event;
    if (typeof minutes !== 'number' || !(minutes > 0) || minutes > MAX_LATER_MINUTES) return `Say how many minutes later: more than 0, and at most ${MAX_LATER_MINUTES}.`;
    return { kind: 'scenario.event-later', ref: eventId, data: { minutes } };
  },

  steer: (state, { eventId, words }) => {
    const here = visitor(state, eventId);
    if (typeof here === 'string') return here;
    if (!given(words)) return `Say what ${nameOf(state, here.castId)} should do.`;
    if (words.trim().length > MAX_STEER_CHARS) return `Keep it to ${MAX_STEER_CHARS} characters.`;
    return { kind: 'scenario.steered', ref: here.castId, data: { ...about(here), words: words.trim() } };
  },

  thank: (state, { eventId }) => {
    const here = visitor(state, eventId);
    if (typeof here === 'string') return here;
    if (here.thanked) return `${nameOf(state, here.castId)} is on the way out already.`;
    return { kind: 'scenario.thanked', ref: here.castId, data: about(here) };
  },

  pass: (state, { factId, handId }) => {
    const hand = state.hands.find((one) => one.why !== 'planned' && (handId === undefined ? factId !== undefined && one.factId === factId : one.id === handId));
    if (!hand) return 'Nobody has a hand up with that any more.';
    return { kind: 'cast.passed', ref: hand.castId, data: handId === undefined ? { factId } : { hand: hand.id } };
  },

  'let-say': (state, { handId }) => {
    const hand = state.hands.find((one) => one.id === handId);
    if (!hand) return 'Nobody has a hand up with that any more.';
    if (hand.eventId !== undefined || hand.factId !== undefined) return 'These are words of the pack: use "fire" or "answer-fact".';
    return occupied(state) ?? { kind: 'cast.said', ref: hand.castId, data: { hand: hand.id, text: hand.text, from: 'model' } };
  },

  'pass-change': (state, { eventId }) => (
    state.events.some(({ event, offered }) => event.id === eventId && offered)
      ? { kind: 'scenario.change-passed', ref: eventId }
      : 'Nobody proposes that change any more.'
  ),

  'bring-in': ({ groundwork }) => {
    if (!groundwork) return 'This round has no groundwork.';
    return groundwork.over ? 'The groundwork is over already.' : { kind: 'scenario.groundwork-over' };
  },

  'ask-decision': (state, { decisionId }) => decided(state, decisionId, 'scenario.decision-asked'),
  'pass-decision': (state, { decisionId }) => decided(state, decisionId, 'scenario.decision-passed'),

  'ask-around': (state) => (
    state.groundwork && !state.groundwork.over
      ? 'The team is not in yet. Bring them in first.'
      : { kind: 'scenario.asked-around', data: { found: state.hands.length > 0 } }
  ),

  'ask-in': (state, { castId }) => {
    if (!state.cast.some((one) => one.castId === castId)) return `There is no "${castId}" in the cast.`;
    return occupied(state) ?? { kind: 'cast.joined', ref: castId, data: {} };
  },

  end: () => ({ kind: 'scenario.ended' }),
};

function decided(state: ScenarioState, id: string, kind: SessionLogKind): Entry | string {
  const decision = state.decisions.find((one) => one.id === id);
  if (!decision) return `There is no question "${id}".`;
  return decision.status === 'open' ? { kind, ref: id } : `The question "${id}" was ${decision.status === 'asked' ? 'asked' : 'put aside'} already.`;
}

function nameOf(state: ScenarioState, castId: CastId | undefined): string {
  return state.cast.find((one) => one.castId === castId)?.name ?? 'Somebody';
}

/** Why nobody can come in now, when somebody is in the room. */
function occupied(state: ScenarioState): string | undefined {
  const { here } = state;
  if (!here) return undefined;
  return here.why === 'introduction' ? 'The team is still being introduced.' : `${nameOf(state, here.castId)} is in the room. One at a time: thank them first.`;
}

/** Whoever is in the room and can be talked to, or why nobody can. */
function visitor(state: ScenarioState, eventId: EventId | undefined): ScenarioPresence | string {
  const { here } = state;
  if (!here) return 'Nobody is visiting now.';
  if (here.why === 'introduction') return 'The team is still being introduced.';
  if (eventId !== undefined && here.eventId !== eventId) return `${nameOf(state, here.castId)} is in the room, and not for "${eventId}".`;
  return here;
}

const about = ({ eventId }: ScenarioPresence): { eventId?: EventId } => (eventId === undefined ? {} : { eventId });

/** A visit that can still happen, or why it cannot. */
function openVisit(state: ScenarioState, eventId: EventId): ScenarioEventState | string {
  const event = openEvent(state, eventId);
  if (typeof event === 'string') return event;
  return event.visit ? event : `"${eventId}" is not a visit.`;
}

/** An event that can still happen, or why it cannot. */
function openEvent(state: ScenarioState, eventId: EventId): ScenarioEventState | string {
  const event = state.events.find((one) => one.event.id === eventId);
  if (!event) return `There is no event "${eventId}" in this pack.`;
  if (event.status === 'fired' || event.status === 'left') return `The event "${eventId}" has already happened.`;
  if (event.status === 'in') return `${nameOf(state, event.event.who)} is in the room for "${eventId}" now.`;
  if (event.status === 'skipped') return `The event "${eventId}" was skipped.`;
  return event;
}

function heldAlone({ holds }: ScenarioEventState): boolean {
  const last = holds.at(-1);
  return last !== undefined && last.to === undefined;
}

function given(reason: unknown): reason is string {
  return typeof reason === 'string' && reason.trim() !== '';
}

function because(reason: unknown): Pick<Entry, 'data'> {
  return given(reason) ? { data: { reason: reason.trim() } } : {};
}
