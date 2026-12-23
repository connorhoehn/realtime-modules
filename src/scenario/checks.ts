// What a participant can be seen to do, as a list that fills in while a round
// runs: done, missed, or still open. It reads the session log and nothing else,
// so it says that something happened and never how well.

import type { PackCheck, PackSeen, ScenarioPack } from './ScenarioPack';
import type { ScenarioState } from './ScenarioState';
import type { SessionLogDraft, SessionLogEntry } from './sessionLog';

/** The kind of an entry with a line somebody said, in `data.text`. The engine writes none: a host that keeps a transcript hands its lines in like this. */
export const SPOKEN_KIND = 'said';

export interface CheckStanding<E = SessionLogDraft> {
  id: string;
  text: string;
  /** `missed`: something it had to come before came first, or the round ended without it. */
  state: 'done' | 'missed' | 'open';
  /** The entry that settled it. Missing while it is open, and when only the end did. */
  by?: E;
}

/** How a pattern of a check is read: capitals make no difference, and `^` and `$` are the ends of each line. */
export const checkPattern = (source: string): RegExp => new RegExp(source, 'im');

/**
 * How each check of the pack stands. `entries` are the round's so far in the
 * order they happened, the session log's and whatever else the host has (what
 * was said, runs of its own). What comes after the round's end is passed over.
 */
export function checkStandings<E extends SessionLogDraft>(pack: ScenarioPack, entries: readonly E[]): CheckStanding<E>[] {
  const end = entries.findIndex(({ kind }) => kind === 'scenario.ended');
  const during = end < 0 ? entries : entries.slice(0, end);
  return (pack.panelOnly.checks ?? []).map(({ id, text, done, before }: PackCheck) => {
    const isDone = seen(pack, done);
    const isTooLate = before ? seen(pack, before) : () => false;
    // One entry may be both, and then it was in time.
    const by = during.find((entry) => isDone(entry) || isTooLate(entry));
    if (by) return { id, text, state: isDone(by) ? 'done' : 'missed', by };
    return { id, text, state: end < 0 ? 'open' : 'missed' };
  });
}

/**
 * What the entries show for the first time: steps of the groundwork that are
 * done, and questions about a decision. The host appends these. `entries` are
 * as in `checkStandings`; a `seq` is kept as what the question is about.
 */
export function newlySeen(pack: ScenarioPack, state: ScenarioState, entries: readonly (SessionLogDraft & Partial<Pick<SessionLogEntry, 'seq'>>)[]): SessionLogDraft[] {
  if (state.status !== 'running') return [];
  const actor = { kind: 'system', id: 'scenario' } as const;
  const done = new Set(state.groundwork?.steps.filter((step) => step.done).map(({ id }) => id));
  const raised = new Set(state.decisions.map(({ id }) => id));
  return [
    ...(pack.groundwork?.steps ?? []).filter((step) => !done.has(step.id) && entries.some(seen(pack, step.done)))
      .map((step) => ({ actor, kind: 'scenario.step-done', ref: step.id })),
    ...(pack.panelOnly.decisions ?? []).filter(({ id }) => !raised.has(id)).flatMap(({ id, when }) => {
      const entry = entries.find(seen(pack, when));
      return entry ? [{ actor, kind: 'scenario.decision-raised', ref: id, ...(entry.seq === undefined ? {} : { data: { because: entry.seq } }) }] : [];
    }),
  ];
}

type Matches = (entry: SessionLogDraft) => boolean;

/**
 * Whether an entry is the thing a check looks for. What the participant did
 * counts, and what their agent ran or changed for them. What the panel does in
 * the room never does.
 */
function seen(pack: ScenarioPack, what: PackSeen): Matches {
  if ('run' in what) {
    const command = checkPattern(what.run);
    const output = what.prints === undefined ? undefined : checkPattern(what.prints);
    return (entry) => ran(entry) && command.test(word(entry, 'command') || word(entry, 'code') || (entry.ref ?? ''))
      && (!output || output.test(word(entry, 'output')));
  }
  if ('edits' in what) {
    const { edits, by } = what;
    return (entry) => changed(entry) && (!by || (by === 'agent') === (entry.kind === 'agent.action')) && (entry.ref === edits || (edits.endsWith('/') && !!entry.ref?.startsWith(edits)));
  }
  if ('asks' in what) {
    return ({ kind, ref, data }) => (kind === 'scenario.fact-answered' && ref === what.asks) || (kind === 'cast.said' && data?.fact === what.asks);
  }
  if ('opens' in what) {
    const path = pack.assets.find(({ id }) => id === what.opens)?.path;
    const places = [what.opens, ...(pack.workspace?.files ?? []).filter((file) => file.path === path).map(({ to }) => to)];
    return (entry) => entry.actor.kind === 'candidate' && ['asset.opened', 'focus'].includes(entry.kind) && places.includes(entry.ref ?? '');
  }
  if ('accepts' in what) {
    return ({ kind, ref, data }) => kind === 'agent.step' && ref === what.accepts && data?.action === 'accepted';
  }
  const words = checkPattern(what.says);
  return (entry) => entry.kind === SPOKEN_KIND && entry.actor.kind === 'candidate' && words.test(word(entry, 'text'));
}

const word = ({ data }: SessionLogDraft, key: string): string => (typeof data?.[key] === 'string' ? data[key] : '');

/** A run of the participant's, or a command of their agent's. */
const ran = (entry: SessionLogDraft): boolean => (entry.kind === 'run' && entry.actor.kind === 'candidate') || (entry.kind === 'agent.action' && word(entry, 'command') !== '');

/** An edit of the participant's, or a tool their agent changed a file with. A tool that was refused changed nothing. */
const changed = ({ kind, actor, data }: SessionLogDraft): boolean => (
  (kind === 'edit' && actor.kind === 'candidate') || (kind === 'agent.action' && data?.stage === 'write' && data.ok !== false)
);
