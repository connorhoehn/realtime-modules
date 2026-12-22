// What the lead (or the host, firing what is due) can do to a round. A command
// becomes a log entry, or a sentence saying why not that a person can read as it
// is. Commands arrive from a browser, so nothing here trusts their shape.

import type { CastId, EventId, FactId } from './ScenarioPack';
import type { ScenarioEventState, ScenarioState } from './ScenarioState';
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
  | { type: 'end' };

export type CommandAnswer = { ok: true; entry: SessionLogDraft } | { ok: false; refusal: string };

/** The slowest pace a command may set. Past it the number is a slip, such as 125 for 1.25. */
export const MAX_PACE = 10;

/** The entry to append for a command, or the reason it is impossible. */
export function commandToEntry(state: ScenarioState, command: ScenarioCommand, actor: SessionLogActor): CommandAnswer {
  const type: unknown = command?.type;
  if (typeof type !== 'string' || !Object.hasOwn(COMMANDS, type)) {
    return { ok: false, refusal: `There is no command "${String(type)}". The commands are ${Object.keys(COMMANDS).join(', ')}.` };
  }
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
    return typeof event === 'string' ? event : { kind: 'scenario.event-fired', ref: eventId };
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

  end: () => ({ kind: 'scenario.ended' }),
};

/** An event that can still happen, or why it cannot. */
function openEvent(state: ScenarioState, eventId: EventId): ScenarioEventState | string {
  const event = state.events.find((one) => one.event.id === eventId);
  if (!event) return `There is no event "${eventId}" in this pack.`;
  if (event.status === 'fired') return `The event "${eventId}" has already happened.`;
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
