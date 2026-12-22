// The round, computed from the pack and the session log every time it is asked
// for. Nothing is kept between calls, so a restart, a second server and a page
// that replays an old round all get the same answer from the same log.
//
// Time runs on the round's clock: minutes since `scenario.started`, standing
// still while the whole round is held and stretched by the pace. An event that
// is held on its own stands still by itself: its due minute moves back by as
// long as it was held, and events `after` it count from when it really fired.

import type { EventId, PackEvent, ScenarioPack } from './ScenarioPack';
import type {
  ScenarioClock, ScenarioDeflection, ScenarioEventState, ScenarioHold, ScenarioMoment, ScenarioState, ScenarioStatus,
} from './ScenarioState';
import { matchesTrigger, parseTrigger, type SessionLogEntry } from './sessionLog';

const MS_PER_MINUTE = 60_000;

/** Minutes are divided and added, so two that should be equal can differ in the last decimals. */
const ROUNDING = 1e-6;

/** The round at `now` (milliseconds). The log may be in any order and may hold an entry more than once. */
export function reduceScenario(pack: ScenarioPack, log: readonly SessionLogEntry[], now: number): ScenarioState {
  const round = new Round(pack);
  for (const entry of inOrder(log)) round.take(entry);
  return round.at(now);
}

/** The events to fire now, the longest due first. A `cue` event that is due is not here: it waits for the lead. */
export function dueEvents(state: ScenarioState): PackEvent[] {
  return state.events
    .filter(({ status, event }) => status === 'due' && event.mode === 'auto')
    .sort((a, b) => (a.dueMinute ?? 0) - (b.dueMinute ?? 0))
    .map(({ event }) => event);
}

function inOrder(log: readonly SessionLogEntry[]): SessionLogEntry[] {
  const bySeq = new Map<number, SessionLogEntry>();
  for (const entry of log) if (!bySeq.has(entry.seq)) bySeq.set(entry.seq, entry);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

interface EventProgress {
  event: PackEvent;
  holds: ScenarioHold[];
  /** When its `on` trigger was first seen. */
  triggered?: number;
  settled?: ScenarioMoment;
  status: 'pending' | 'fired' | 'skipped';
}

/** What an entry does to the round. False when it changes nothing, such as firing an event a second time. */
type Effect = (round: Round, entry: SessionLogEntry, moment: ScenarioMoment) => boolean;

class Round {
  private readonly events: Map<EventId, EventProgress>;
  private readonly answered = new Map<string, ScenarioMoment>();
  private readonly deflections: ScenarioDeflection[] = [];
  private readonly holds: ScenarioHold[] = [];
  private readonly paces: ScenarioState['paces'] = [];
  private startedAt?: number;
  private endedAt?: number;
  /** The clock is worked out from the last time it changed, so entries that do not touch it cannot shift it. */
  private base = { minute: 0, at: 0 };
  private latest = -Infinity;

  constructor(private readonly pack: ScenarioPack) {
    this.events = new Map(pack.events.map((event) => [event.id, { event, holds: [], status: 'pending' }]));
  }

  take(entry: SessionLogEntry): void {
    // Two servers' clocks may disagree a little; the round's clock never goes back.
    this.latest = Math.max(this.latest, entry.at);
    const effect = EFFECTS.get(entry.kind);
    const reason = entry.data?.reason;
    const moment: ScenarioMoment = {
      seq: entry.seq, at: this.latest, minute: this.minuteAt(this.latest), by: entry.actor,
      ...(typeof reason === 'string' ? { reason } : {}),
    };
    if (effect && !effect(this, entry, moment)) return;
    if (!this.open) return;
    for (const progress of this.events.values()) {
      const { when } = progress.event;
      if ('on' in when && progress.triggered === undefined && matchesTrigger(parseTrigger(when.on), entry)) {
        progress.triggered = moment.minute;
      }
    }
  }

  get status(): ScenarioStatus {
    if (this.startedAt === undefined) return 'waiting';
    if (this.endedAt !== undefined) return 'ended';
    return this.openHold(this.holds) ? 'held' : 'running';
  }

  /** Started and not ended, on hold or not. */
  private get open(): boolean {
    return this.status === 'running' || this.status === 'held';
  }

  private get pace(): number {
    return this.paces.at(-1)?.factor ?? 1;
  }

  private minuteAt(at: number): number {
    if (this.status !== 'running') return this.base.minute;
    return this.base.minute + Math.max(0, at - this.base.at) / MS_PER_MINUTE / this.pace;
  }

  /** Every change to the clock comes through here: the minute so far is kept, then the change counts from it. */
  private changeClock(moment: ScenarioMoment, change: () => void): true {
    this.base = { minute: moment.minute, at: moment.at };
    change();
    return true;
  }

  private openHold(holds: ScenarioHold[]): ScenarioHold | undefined {
    const last = holds.at(-1);
    return last && !last.to ? last : undefined;
  }

  private close(hold: ScenarioHold | undefined, moment: ScenarioMoment): void {
    if (hold) Object.assign(hold, { to: moment, minutes: (moment.at - hold.from.at) / MS_PER_MINUTE });
  }

  start(moment: ScenarioMoment): boolean {
    if (this.status !== 'waiting') return false;
    return this.changeClock(moment, () => { this.startedAt = moment.at; });
  }

  end(moment: ScenarioMoment): boolean {
    if (!this.open) return false;
    for (const { holds } of this.events.values()) this.close(this.openHold(holds), moment);
    this.close(this.openHold(this.holds), moment);
    return this.changeClock(moment, () => { this.endedAt = moment.at; });
  }

  setPace(factor: unknown, moment: ScenarioMoment): boolean {
    if (this.status === 'ended' || typeof factor !== 'number' || !(factor > 0) || !Number.isFinite(factor)) return false;
    return this.changeClock(moment, () => { this.paces.push({ factor, set: moment }); });
  }

  hold(ref: string | undefined, moment: ScenarioMoment): boolean {
    const holds = this.holdsOf(ref);
    if (!holds || this.openHold(holds)) return false;
    const begin = (): void => { holds.push({ from: moment, minutes: 0 }); };
    if (holds === this.holds) return this.changeClock(moment, begin);
    begin();
    return true;
  }

  release(ref: string | undefined, moment: ScenarioMoment): boolean {
    const holds = this.holdsOf(ref);
    const open = holds && this.openHold(holds);
    if (!open) return false;
    if (holds === this.holds) return this.changeClock(moment, () => this.close(open, moment));
    this.close(open, moment);
    return true;
  }

  /** The holds an entry is about: the round's own for `all`, an event's while it can still happen, or none. */
  private holdsOf(ref: string | undefined): ScenarioHold[] | undefined {
    if (!this.open) return undefined;
    if (ref === 'all') return this.holds;
    const progress = this.events.get(ref ?? '');
    return progress?.status === 'pending' ? progress.holds : undefined;
  }

  /** Fires or skips an event. The first entry to do either is the one that counts. */
  settle(ref: string | undefined, status: 'fired' | 'skipped', moment: ScenarioMoment): boolean {
    const progress = this.events.get(ref ?? '');
    if (!progress || progress.status !== 'pending' || !this.open) return false;
    this.close(this.openHold(progress.holds), moment);
    Object.assign(progress, { status, settled: moment });
    return true;
  }

  answer(ref: string | undefined, moment: ScenarioMoment): boolean {
    const fact = this.pack.facts.find((one) => one.id === ref);
    if (!this.open || !fact) return false;
    if (!this.answered.has(fact.id)) this.answered.set(fact.id, moment);
    return true;
  }

  deflect(ref: string | undefined, index: unknown, said: ScenarioMoment): boolean {
    const member = this.pack.cast.find((one) => one.id === ref);
    if (!this.open || !member || typeof index !== 'number' || !Object.hasOwn(member.deflections, index)) return false;
    this.deflections.push({ castId: member.id, index, said });
    return true;
  }

  at(now: number): ScenarioState {
    const { pack, status } = this;
    const at = Math.max(now, this.latest);
    const minute = this.minuteAt(at);
    const lasting = (holds: ScenarioHold[]): ScenarioHold[] => holds.map((hold) => (
      hold.to ? { ...hold } : { ...hold, minutes: (at - hold.from.at) / MS_PER_MINUTE }
    ));
    const clock: ScenarioClock = {
      minute, at, running: status === 'running', pace: this.pace,
      ...(this.startedAt === undefined ? {} : { startedAt: this.startedAt }),
      ...(this.endedAt === undefined ? {} : { endedAt: this.endedAt }),
    };
    const times = new EventTimes(this.events, minute);
    return {
      packId: pack.id,
      version: pack.version,
      minutes: pack.minutes,
      status,
      clock,
      events: [...this.events.values()].map((progress): ScenarioEventState => {
        const { planned, due, known } = times.of(progress);
        return {
          event: progress.event,
          status: this.eventStatus(progress, known && due !== undefined && minute >= due - ROUNDING),
          ...(known && planned !== undefined ? { plannedMinute: planned } : {}),
          ...(due === undefined ? {} : { dueMinute: due }),
          holds: lasting(progress.holds),
          ...(progress.settled ? { settled: progress.settled } : {}),
        };
      }),
      facts: pack.facts.map(({ id }) => ({ factId: id, ...(this.answered.has(id) ? { answered: this.answered.get(id) } : {}) })),
      cast: pack.cast.map(({ id, deflections }) => ({
        castId: id,
        ...(deflections.length > 0 ? { nextDeflection: ((this.deflections.filter(({ castId }) => castId === id).at(-1)?.index ?? -1) + 1) % deflections.length } : {}),
      })),
      deflections: [...this.deflections],
      holds: lasting(this.holds),
      paces: [...this.paces],
    };
  }

  private eventStatus(progress: EventProgress, reached: boolean): ScenarioEventState['status'] {
    if (progress.status !== 'pending') return progress.status;
    if (!this.open) return 'pending';
    if (this.status === 'held' || this.openHold(progress.holds)) return 'held';
    return reached ? 'due' : 'pending';
  }
}

interface EventTime {
  /** The minute the pack meant, and the same with the event's own holds counted. */
  planned?: number;
  due?: number;
  /** Whether what the event waits for has happened, so `planned` is a fact and not a forecast. */
  known: boolean;
}

/** Works out when each event is due. One event can wait for another, so answers are kept as they are found. */
class EventTimes {
  private readonly found = new Map<EventId, EventTime>();

  constructor(private readonly events: Map<EventId, EventProgress>, private readonly minute: number) {}

  of(progress: EventProgress): EventTime {
    const { id } = progress.event;
    const earlier = this.found.get(id);
    if (earlier) return earlier;
    // Stands in while this one is worked out, so a pack nobody checked, with a circle in it, still gets an answer.
    this.found.set(id, { known: false });
    const { from, wait, known } = this.countdown(progress);
    const time: EventTime = from === undefined
      ? { known }
      : { planned: from + wait, due: this.afterHolds(from, from + wait, progress.holds), known };
    this.found.set(id, time);
    return time;
  }

  /** Where an event's countdown begins and how long it is. */
  private countdown({ event: { when }, triggered, settled }: EventProgress): { from?: number; wait: number; known: boolean } {
    if ('at' in when) return { from: 0, wait: when.at, known: true };
    if ('on' in when) return { from: triggered, wait: 0, known: triggered !== undefined };
    const before = this.events.get(when.after);
    if (!before) return { wait: when.minutes, known: false };
    if (before.settled) return { from: before.settled.minute, wait: when.minutes, known: true };
    if (settled) return { wait: when.minutes, known: false }; // Fired by hand before its turn: there is nothing left to forecast.
    const { due } = this.of(before);
    return { from: due === undefined ? undefined : Math.max(due, this.minute), wait: when.minutes, known: false };
  }

  /** The due minute moved back by each hold that caught the countdown still running. */
  private afterHolds(from: number, planned: number, holds: ScenarioHold[]): number {
    return holds.reduce((due, hold) => {
      const until = hold.to?.minute ?? this.minute;
      return hold.from.minute <= due && until > from ? due + until - Math.max(hold.from.minute, from) : due;
    }, planned);
  }
}

const EFFECTS = new Map<string, Effect>([
  ['scenario.started', (round, _entry, moment) => round.start(moment)],
  ['scenario.event-fired', (round, entry, moment) => round.settle(entry.ref, 'fired', moment)],
  ['scenario.event-skipped', (round, entry, moment) => round.settle(entry.ref, 'skipped', moment)],
  ['scenario.event-held', (round, entry, moment) => round.hold(entry.ref, moment)],
  ['scenario.event-released', (round, entry, moment) => round.release(entry.ref, moment)],
  ['scenario.fact-answered', (round, entry, moment) => round.answer(entry.ref, moment)],
  ['scenario.fact-deflected', (round, entry, moment) => round.deflect(entry.ref, entry.data?.index, moment)],
  ['scenario.pace', (round, entry, moment) => round.setPace(entry.data?.factor, moment)],
  ['scenario.ended', (round, _entry, moment) => round.end(moment)],
]);
