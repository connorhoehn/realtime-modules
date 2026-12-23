// The round, computed from the pack and the session log every time it is asked
// for. Nothing is kept between calls, so a restart, a second server and a page
// that replays an old round all get the same answer from the same log.
//
// Time runs on the round's clock: minutes since `scenario.started`, standing
// still while the whole round is held and stretched by the pace. An event that
// is held on its own stands still by itself: its due minute moves back by as
// long as it was held, and events `after` it count from when it really fired.
//
// A visit is due like any event and then waits for the lead. Events `after` it
// count from when the visitor has left.
//
// With groundwork nothing is due before it is over, and every `at` counts from there.

import type { EventId, PackEvent, PackFact, PackVisit, ScenarioPack } from './ScenarioPack';
import { packMinute } from './packMinute';
import { releaseResult } from './releaseResult';
import type {
  ScenarioAskedAround, ScenarioCastLine, ScenarioClock, ScenarioDecision, ScenarioDeflection, ScenarioEventState, ScenarioGroundwork, ScenarioHand, ScenarioHold, ScenarioMoment, ScenarioPresence,
  ScenarioRelease, ScenarioStageState, ScenarioState, ScenarioStatus, ScenarioSteer, ScenarioVisitState,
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
  /** Each time the lead put it off. */
  later: { minutes: number; set: ScenarioMoment }[];
  left?: ScenarioMoment;
  offered?: { by: string; set: ScenarioMoment };
}

/** A hand that is not a planned line's: with a fact, an event before its time, or words of a director's. */
interface RaisedHand { castId: string; why: 'asked' | 'more'; question?: string; fact?: PackFact; event?: PackEvent; own?: string; by?: string; up: ScenarioMoment }

/** What an entry does to the round. False when it changes nothing, such as firing an event a second time. */
type Effect = (round: Round, entry: SessionLogEntry, moment: ScenarioMoment) => boolean;

class Round {
  private readonly events: Map<EventId, EventProgress>;
  private readonly answered = new Map<string, ScenarioMoment>();
  private readonly deflections: ScenarioDeflection[] = [];
  private readonly holds: ScenarioHold[] = [];
  private readonly paces: ScenarioState['paces'] = [];
  private introduced?: ScenarioMoment;
  private here?: ScenarioPresence;
  private readonly said: ScenarioCastLine[] = [];
  private readonly steers: ScenarioSteer[] = [];
  /** The one hand that is not up because of the clock: an answer, or something more. A newer one takes its place. */
  private hand?: RaisedHand;
  private askedAround?: ScenarioAskedAround;
  private readonly steps = new Map<string, ScenarioMoment>();
  private broughtIn?: ScenarioMoment;
  private readonly decisions: ScenarioDecision[] = [];
  private readonly releases: ScenarioRelease[] = [];
  private startedAt?: number;
  private endedAt?: number;
  /** The clock is worked out from the last time it changed, so entries that do not touch it cannot shift it. */
  private base = { minute: 0, at: 0 };
  private latest = -Infinity;

  constructor(private readonly pack: ScenarioPack) {
    this.events = new Map(pack.events.map((event) => [event.id, { event, holds: [], status: 'pending', later: [] }]));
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
    if (this.here) this.leave(this.here.castId, moment);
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
    return progress?.status === 'pending' && !progress.event.visit ? progress.holds : undefined;
  }

  /** Fires or skips an event. The first entry to do either is the one that counts. */
  settle(ref: string | undefined, status: 'fired' | 'skipped', moment: ScenarioMoment): boolean {
    const progress = this.events.get(ref ?? '');
    if (!progress || progress.status !== 'pending' || !this.open) return false;
    if (status === 'fired' && progress.event.visit) return false; // Somebody comes in by `cast.joined`.
    this.close(this.openHold(progress.holds), moment);
    Object.assign(progress, { status, settled: moment });
    if (this.hand?.event?.id === ref) this.hand = undefined;
    return true;
  }

  answer(ref: string | undefined, moment: ScenarioMoment): boolean {
    const fact = this.pack.facts.find((one) => one.id === ref);
    if (!this.open || !fact) return false;
    if (!this.answered.has(fact.id)) this.answered.set(fact.id, moment);
    if (this.hand?.fact?.id === fact.id) this.hand = undefined;
    return true;
  }

  /** Somebody wants to say something the round did not plan for now: a fact of theirs, or a planned line before its time. */
  raise(ref: string | undefined, data: Record<string, unknown> = {}, up: ScenarioMoment): boolean {
    const fact = this.pack.facts.find(({ id, holder }) => id === data.factId && holder === ref);
    const progress = this.events.get(typeof data.eventId === 'string' ? data.eventId : '');
    const event = progress?.status === 'pending' && !progress.event.visit && progress.event.who === ref ? progress.event : undefined;
    const own = !fact && !event && this.pack.cast.some(({ id }) => id === ref) ? textIn(data.words) : undefined;
    if (!this.open || !this.teamTime(up.minute).known || ref === undefined || (!fact && !event && own === undefined) || (fact && this.answered.has(fact.id))) return false;
    const by = textIn(data.by);
    this.hand = {
      castId: ref, why: data.why === 'more' ? 'more' : 'asked', ...(typeof data.question === 'string' ? { question: data.question } : {}),
      ...(fact ? { fact } : event ? { event } : { own }), ...(by === undefined ? {} : { by }), up,
    };
    return true;
  }

  pass(data: Record<string, unknown> = {}): boolean {
    if (!this.hand || (data.hand === undefined ? this.hand.fact === undefined || this.hand.fact.id !== data.factId : raisedId(this.hand) !== data.hand)) return false;
    this.hand = undefined;
    return true;
  }

  askAround(found: unknown, set: ScenarioMoment): boolean {
    if (!this.open) return false;
    this.askedAround = { set, found: found === true };
    return true;
  }

  stepDone(ref: string | undefined, moment: ScenarioMoment): boolean {
    if (!this.open || !this.pack.groundwork?.steps.some(({ id }) => id === ref) || this.steps.has(ref!)) return false;
    this.steps.set(ref!, moment);
    return true;
  }

  bringIn(moment: ScenarioMoment): boolean {
    if (!this.open || !this.pack.groundwork || this.broughtIn) return false;
    this.broughtIn = moment;
    return true;
  }

  /** A question of the pack's, or one with its own words in `text`. */
  raiseDecision(ref: string | undefined, data: Record<string, unknown> = {}, raised: ScenarioMoment): boolean {
    const ask = this.pack.panelOnly.decisions?.find(({ id }) => id === ref)?.ask ?? textIn(data.text);
    const by = textIn(data.by);
    if (!this.open || ref === undefined || ask === undefined || this.decisions.some(({ id }) => id === ref)) return false;
    this.decisions.push({ id: ref, ask, raised, ...(typeof data.because === 'number' ? { because: data.because } : {}), ...(by === undefined ? {} : { by }), status: 'open' });
    return true;
  }

  settleDecision(ref: string | undefined, status: 'asked' | 'passed', settled: ScenarioMoment): boolean {
    const decision = this.decisions.find(({ id }) => id === ref);
    if (!this.open || decision?.status !== 'open') return false;
    Object.assign(decision, { status, settled });
    return true;
  }

  /** A director proposes a change of the pack's before its minute. */
  offer(ref: string | undefined, by: unknown, set: ScenarioMoment): boolean {
    const progress = this.events.get(ref ?? '');
    const name = textIn(by);
    if (!this.open || !this.teamTime(set.minute).known || name === undefined || progress?.status !== 'pending' || progress.event.does !== 'change') return false;
    progress.offered = { by: name, set };
    return true;
  }

  withdraw(ref: string | undefined): boolean {
    const progress = this.events.get(ref ?? '');
    if (!this.open || !progress?.offered) return false;
    progress.offered = undefined;
    return true;
  }

  /** What ended the groundwork, whichever came first. */
  private groundworkOver(minute: number): ScenarioGroundwork['over'] {
    const { groundwork } = this.pack;
    if (!groundwork) return undefined;
    const done = groundwork.steps.flatMap(({ id }) => this.steps.get(id) ?? []);
    const ends: NonNullable<ScenarioGroundwork['over']>[] = [
      ...(done.length === groundwork.steps.length ? [{ minute: Math.max(...done.map((moment) => moment.minute)), by: 'steps' as const }] : []),
      ...(this.broughtIn ? [{ minute: this.broughtIn.minute, by: 'lead' as const }] : []),
      ...(minute >= groundwork.atMost - ROUNDING ? [{ minute: groundwork.atMost, by: 'time' as const }] : []),
    ];
    return ends.sort((a, b) => a.minute - b.minute)[0];
  }

  /** The minute the pack's times count from, and whether it has come. */
  private teamTime(minute: number): { minute: number; known: boolean } {
    if (!this.pack.groundwork) return { minute: 0, known: true };
    const over = this.groundworkOver(minute);
    return over ? { minute: over.minute, known: true } : { minute: this.pack.groundwork.atMost, known: false };
  }

  deflect(ref: string | undefined, index: unknown, said: ScenarioMoment): boolean {
    const member = this.pack.cast.find((one) => one.id === ref);
    if (!this.open || !member || typeof index !== 'number' || !Object.hasOwn(member.deflections, index)) return false;
    this.deflections.push({ castId: member.id, index, said });
    return true;
  }

  putOff(ref: string | undefined, minutes: unknown, set: ScenarioMoment): boolean {
    const progress = this.events.get(ref ?? '');
    if (!this.open || progress?.status !== 'pending') return false;
    if (typeof minutes !== 'number' || !(minutes > 0) || !Number.isFinite(minutes)) return false;
    progress.later.push({ minutes, set });
    progress.offered = undefined;
    if (this.hand?.event?.id === ref) this.hand = undefined;
    return true;
  }

  introduce(moment: ScenarioMoment): boolean {
    if (!this.open || this.introduced || !this.pack.cast.some(({ intro }) => intro !== undefined)) return false;
    this.introduced = moment;
    return true;
  }

  /** Somebody comes in: for a visit, to introduce themselves, or because they were asked for. The first to come has the room. */
  join(ref: string | undefined, data: Record<string, unknown> = {}, since: ScenarioMoment): boolean {
    const member = this.pack.cast.find(({ id }) => id === ref);
    if (!this.open || this.here || !member) return false;
    const { eventId, introduction } = data;
    if (introduction === true) {
      if (!this.introduced || member.intro === undefined || this.hasIntroduced(member.id)) return false;
      this.here = { castId: member.id, why: 'introduction', since };
    } else if (eventId === undefined) {
      this.here = { castId: member.id, why: 'asked', since };
      // They were asked by name since: whoever wanted to answer the last question is too late.
      if (this.hand?.why === 'asked') this.hand = undefined;
    } else {
      const progress = typeof eventId === 'string' ? this.events.get(eventId) : undefined;
      if (!progress?.event.visit || progress.event.who !== member.id || progress.status !== 'pending' || !this.ready(progress.event.visit)) return false;
      Object.assign(progress, { status: 'fired', settled: since });
      this.here = { castId: member.id, why: 'visit', eventId: progress.event.id, since };
    }
    return true;
  }

  /** A line counts while its speaker is in the room, or when the lead let them say it. */
  speak(ref: string | undefined, data: Record<string, unknown> = {}, said: ScenarioMoment): boolean {
    const { here, hand } = this;
    if (data.hand !== undefined) {
      if (!this.open || hand?.own === undefined || hand.castId !== ref || raisedId(hand) !== data.hand) return false;
      this.said.push({ castId: hand.castId, why: 'asked', text: hand.own, points: [], from: 'model', said });
      this.hand = undefined;
      return true;
    }
    const { text, points, from } = data;
    if (!here || here.castId !== ref || typeof text !== 'string' || text.trim() === '') return false;
    const known = this.events.get(here.eventId ?? '')?.event.visit?.points.map(({ id }) => id) ?? [];
    this.said.push({
      castId: here.castId, why: here.why, ...(here.eventId === undefined ? {} : { eventId: here.eventId }),
      text, points: Array.isArray(points) ? known.filter((id) => points.includes(id)) : [], from: from === 'model' ? 'model' : 'stored', said,
    });
    return true;
  }

  leave(ref: string | undefined, moment: ScenarioMoment): boolean {
    const { here } = this;
    if (!here || here.castId !== ref) return false;
    const progress = this.events.get(here.eventId ?? '');
    if (progress) progress.left = moment;
    this.here = undefined;
    return true;
  }

  thank(ref: string | undefined, moment: ScenarioMoment): boolean {
    const { here } = this;
    if (!here || here.castId !== ref || here.thanked) return false;
    this.here = { ...here, thanked: moment };
    return true;
  }

  steer(ref: string | undefined, words: unknown, given: ScenarioMoment): boolean {
    const { here } = this;
    if (!here || here.castId !== ref || typeof words !== 'string' || words.trim() === '') return false;
    this.steers.push({ castId: here.castId, ...(here.eventId === undefined ? {} : { eventId: here.eventId }), words, given });
    return true;
  }

  releaseMade(data: Record<string, unknown> = {}, made: ScenarioMoment): boolean {
    const { version, file, sha } = data;
    if (!this.open || typeof version !== 'number' || typeof file !== 'string' || typeof sha !== 'string') return false;
    if (this.releases.some((release) => release.version === version)) return false;
    this.releases.push({ version, file, sha, made });
    return true;
  }

  /** Its answer may come after the round has ended: the report wants it all the same. */
  releaseRan(data: Record<string, unknown> = {}, ran: ScenarioMoment): boolean {
    const release = this.releases.find(({ version }) => version === data.version);
    if (!release || release.ran || typeof data.ok !== 'boolean') return false;
    const result = releaseResult(data.result);
    Object.assign(release, {
      ran, ok: data.ok, ...(result ? { result } : {}), ...(typeof data.problem === 'string' ? { problem: data.problem } : {}),
    });
    return true;
  }

  private hasIntroduced(castId: string): boolean {
    return this.said.some((line) => line.why === 'introduction' && line.castId === castId);
  }

  /** When the first release that started had run. */
  private get firstRelease(): ScenarioMoment | undefined {
    return this.releases.filter(({ ok }) => ok).map(({ ran }) => ran!).sort((a, b) => a.seq - b.seq)[0];
  }

  private ready(visit: PackVisit): boolean {
    return visit.needs !== 'release' || this.firstRelease !== undefined;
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
    const team = this.teamTime(minute);
    const over = this.groundworkOver(minute);
    const times = new EventTimes(this.events, minute, team, this.firstRelease?.minute);
    const events = [...this.events.values()].map((progress): ScenarioEventState => {
      const { planned, due, known } = times.of(progress);
      return {
        event: progress.event,
        status: this.eventStatus(progress, known && due !== undefined && minute >= due - ROUNDING),
        ...(known && planned !== undefined ? { plannedMinute: planned } : {}),
        ...(due === undefined ? {} : { dueMinute: due }),
        holds: lasting(progress.holds),
        ...(progress.settled ? { settled: progress.settled } : {}),
        ...(progress.event.visit ? { visit: this.visitState(progress, progress.event.visit) } : {}),
        ...(progress.offered && progress.status === 'pending' ? { offered: progress.offered } : {}),
      };
    });
    return {
      packId: pack.id,
      version: pack.version,
      minutes: pack.minutes,
      status,
      clock,
      events,
      facts: pack.facts.map(({ id }) => ({ factId: id, ...(this.answered.has(id) ? { answered: this.answered.get(id) } : {}) })),
      cast: pack.cast.map(({ id, name, deflections }) => ({
        castId: id,
        name,
        ...(deflections.length > 0 ? { nextDeflection: ((this.deflections.filter(({ castId }) => castId === id).at(-1)?.index ?? -1) + 1) % deflections.length } : {}),
      })),
      deflections: [...this.deflections],
      ...(pack.groundwork ? {
        groundwork: {
          steps: pack.groundwork.steps.map(({ id, text }) => ({ id, text, ...(this.steps.has(id) ? { done: this.steps.get(id) } : {}) })),
          atMost: pack.groundwork.atMost,
          ...(over ? { over } : {}),
        },
      } : {}),
      decisions: this.decisions.map((decision) => ({ ...decision })),
      stages: stageStates(pack, events, Math.max(0, minute - team.minute), this.startedAt !== undefined),
      ...(this.introduced ? { introduced: this.introduced } : {}),
      introductions: pack.cast.filter(({ intro }) => intro !== undefined).map(({ id }) => {
        const line = this.said.find(({ why, castId }) => why === 'introduction' && castId === id);
        return { castId: id, ...(line ? { said: line.said } : {}) };
      }),
      ...(this.here ? { here: { ...this.here } } : {}),
      said: [...this.said],
      steers: [...this.steers],
      hands: status === 'running' ? this.hands(events) : [],
      ...(this.askedAround ? { askedAround: this.askedAround } : {}),
      releases: this.releases.map((release) => ({ ...release })),
      holds: lasting(this.holds),
      paces: [...this.paces],
    };
  }

  private hands(events: ScenarioEventState[]): ScenarioHand[] {
    const { hand } = this;
    const planned = events
      .filter(({ event, status }) => status === 'due' && event.who !== undefined && !event.visit && event.id !== hand?.event?.id)
      .sort((a, b) => a.dueMinute! - b.dueMinute!)
      .map(({ event, dueMinute }): ScenarioHand => ({ ...handOf(event), why: 'planned', upMinute: dueMinute! }));
    if (!hand) return planned;
    const { castId, why, question, fact, event, own, by, up } = hand;
    const first = event ? handOf(event) : { id: raisedId(hand), castId, text: fact?.text ?? own, ...(fact ? { factId: fact.id } : {}), waits: false };
    return [{ ...first, why, ...(question === undefined ? {} : { question }), upMinute: up.minute, ...(by === undefined ? {} : { by, waits: true }) }, ...planned];
  }

  private visitState({ event, later, left }: EventProgress, visit: PackVisit): ScenarioVisitState {
    const lines = this.said.filter(({ eventId }) => eventId === event.id);
    return {
      points: visit.points.map(({ id }) => {
        const line = lines.find(({ points }) => points.includes(id));
        return { id, ...(line ? { made: line.said } : {}) };
      }),
      lines: lines.length,
      ...(later.length > 0 ? { later: later.at(-1) } : {}),
      ...(left ? { left } : {}),
    };
  }

  private eventStatus(progress: EventProgress, reached: boolean): ScenarioEventState['status'] {
    if (progress.event.visit && progress.status === 'fired') return progress.left ? 'left' : 'in';
    if (progress.status !== 'pending') return progress.status;
    if (!this.open) return 'pending';
    if (progress.event.visit) return reached ? 'waiting' : 'pending';
    if (this.status === 'held' || this.openHold(progress.holds)) return 'held';
    return reached ? 'due' : 'pending';
  }
}

const textIn = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value : undefined);
const raisedId = ({ fact, event, up }: RaisedHand): string => (fact ? `fact:${fact.id}` : event ? `event:${event.id}` : `own:${up.seq}`);

/** The hand of whoever says a planned line. */
const handOf = ({ id, who, text, mode }: PackEvent): Omit<ScenarioHand, 'why' | 'upMinute'> => (
  { id: `event:${id}`, castId: who!, ...(text === undefined ? {} : { text }), eventId: id, waits: mode === 'cue' }
);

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

  constructor(private readonly events: Map<EventId, EventProgress>, private readonly minute: number, private readonly team: { minute: number; known: boolean }, private readonly released?: number) {}

  of(progress: EventProgress): EventTime {
    const { id } = progress.event;
    const earlier = this.found.get(id);
    if (earlier) return earlier;
    // Stands in while this one is worked out, so a pack nobody checked, with a circle in it, still gets an answer.
    this.found.set(id, { known: false });
    const countdown = this.countdown(progress);
    const { wait } = countdown;
    const from = countdown.from === undefined ? undefined : Math.max(countdown.from, this.team.minute);
    const known = countdown.known && this.team.known;
    const time: EventTime = from === undefined
      ? { known }
      : { planned: from + wait, due: this.whenReady(progress, this.afterHolds(from, from + wait, progress.holds)), known };
    this.found.set(id, time);
    return time;
  }

  /** Where an event's countdown begins and how long it is. */
  private countdown({ event: { when }, triggered, settled }: EventProgress): { from?: number; wait: number; known: boolean } {
    if ('at' in when) return { from: 0, wait: when.at, known: true };
    if ('on' in when) return { from: triggered, wait: 0, known: triggered !== undefined };
    const before = this.events.get(when.after);
    if (!before) return { wait: when.minutes, known: false };
    const over = before.event.visit && before.status === 'fired' ? before.left : before.settled;
    if (over) return { from: over.minute, wait: when.minutes, known: true };
    if (settled) return { wait: when.minutes, known: false }; // Fired by hand before its turn: there is nothing left to forecast.
    const { due } = this.of(before);
    return { from: due === undefined ? undefined : Math.max(due, this.minute), wait: when.minutes, known: false };
  }

  /** The due minute with every "later" counted, and for a visit not before the release it needs has run. */
  private whenReady({ event: { visit }, later }: EventProgress, due: number): number | undefined {
    const put = later.reduce((minute, { minutes, set }) => Math.max(minute, set.minute) + minutes, due);
    if (visit?.needs !== 'release') return put;
    return this.released === undefined ? undefined : Math.max(put, this.released);
  }

  /** The due minute moved back by each hold that caught the countdown still running. */
  private afterHolds(from: number, planned: number, holds: ScenarioHold[]): number {
    return holds.reduce((due, hold) => {
      const until = hold.to?.minute ?? this.minute;
      return hold.from.minute <= due && until > from ? due + until - Math.max(hold.from.minute, from) : due;
    }, planned);
  }
}

/** The pack's stages as they stand. The clock moves them on, and nobody is left behind in one that is over. */
function stageStates(pack: ScenarioPack, events: ScenarioEventState[], minute: number, begun: boolean): ScenarioStageState[] {
  const stages = pack.stages ?? [];
  if (stages.length === 0) return [];
  const byId = new Map(pack.events.map((event) => [event.id, event]));
  const at = (when: number): number => Math.max(0, stages.filter((stage) => stage.at <= when + ROUNDING).length - 1);
  const visits = events.flatMap(({ event, status }) => {
    if (!event.visit) return [];
    const named = stages.findIndex(({ id }) => id === event.visit?.stage);
    return [{ id: event.id, status, stage: named >= 0 ? named : at(packMinute(event, byId).minute) }];
  });
  const reached = Math.max(at(minute), ...visits.filter(({ status }) => status === 'left').map(({ stage }) => stage));
  const now = !begun ? -1 : visits.find(({ status }) => status === 'in')?.stage
    ?? Math.min(reached, ...visits.filter(({ status }) => status === 'waiting').map(({ stage }) => stage));
  return stages.map((stage, index) => ({
    stage,
    status: index < now ? 'past' : index > now ? 'ahead' : 'now',
    visits: visits.filter((visit) => visit.stage === index).map(({ id }) => id),
  }));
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
  ['scenario.event-later', (round, entry, moment) => round.putOff(entry.ref, entry.data?.minutes, moment)],
  ['scenario.steered', (round, entry, moment) => round.steer(entry.ref, entry.data?.words, moment)],
  ['scenario.thanked', (round, entry, moment) => round.thank(entry.ref, moment)],
  ['scenario.ended', (round, _entry, moment) => round.end(moment)],
  ['cast.introduced', (round, _entry, moment) => round.introduce(moment)],
  ['cast.joined', (round, entry, moment) => round.join(entry.ref, entry.data, moment)],
  ['cast.said', (round, entry, moment) => round.speak(entry.ref, entry.data, moment)],
  ['cast.left', (round, entry, moment) => round.leave(entry.ref, moment)],
  ['cast.hand', (round, entry, moment) => round.raise(entry.ref, entry.data, moment)],
  ['cast.passed', (round, entry) => round.pass(entry.data)],
  ['scenario.asked-around', (round, entry, moment) => round.askAround(entry.data?.found, moment)],
  ['scenario.step-done', (round, entry, moment) => round.stepDone(entry.ref, moment)],
  ['scenario.groundwork-over', (round, _entry, moment) => round.bringIn(moment)],
  ['scenario.decision-raised', (round, entry, moment) => round.raiseDecision(entry.ref, entry.data, moment)],
  ['scenario.decision-asked', (round, entry, moment) => round.settleDecision(entry.ref, 'asked', moment)],
  ['scenario.decision-passed', (round, entry, moment) => round.settleDecision(entry.ref, 'passed', moment)],
  ['scenario.change-offered', (round, entry, moment) => round.offer(entry.ref, entry.data?.by, moment)],
  ['scenario.change-passed', (round, entry) => round.withdraw(entry.ref)],
  ['release.made', (round, entry, moment) => round.releaseMade(entry.data, moment)],
  ['release.ran', (round, entry, moment) => round.releaseRan(entry.data, moment)],
]);
