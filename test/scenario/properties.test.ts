// Rounds nobody would write by hand: random packs, a lead who presses anything,
// servers that miss ticks, and logs that arrive twice and out of order. The
// numbers come from a seed, so a failure is the same failure every time.

import {
  commandToEntry, dueEvents, participantView, reduceScenario, validatePack,
  type PackEvent, type ScenarioCommand, type ScenarioPack, type ScenarioState, type SessionLogEntry,
} from '../../src/scenario';
import { fixturePack, LEAD, MINUTE, PARTICIPANT, START, SYSTEM, TestRound } from './support';

const ROUNDS = 150;

type Random = { (): number; below(limit: number): number; pick<T>(items: readonly T[]): T };

/** mulberry32: small, and the same on every machine. */
function seeded(seed: number): Random {
  let state = seed;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const below = (limit: number): number => Math.floor(next() * limit);
  return Object.assign(next, { below, pick: <T>(items: readonly T[]): T => items[below(items.length)] });
}

function randomPack(random: Random): ScenarioPack {
  const events: PackEvent[] = Array.from({ length: 1 + random.below(10) }, (_, index) => {
    const kind = index === 0 ? 0 : random.below(4);
    const before = `e${random.below(Math.max(1, index))}`;
    return {
      id: `e${index}`,
      when: kind === 0 ? { at: random.below(40) }
        : kind === 1 ? { on: random.pick(['asset.opened:deck', 'edit', `scenario.event-fired:${before}`]) }
          : { after: before, minutes: random.below(3) },
      does: 'checkpoint',
      text: 'Where are you?',
      mode: random() < 0.75 ? 'auto' : 'cue',
      required: random() < 0.5,
    };
  });
  const pack: ScenarioPack = { ...fixturePack(), minutes: 60, events, assets: [{ id: 'deck', title: 'Deck', kind: 'file', path: 'assets/deck.pptx', from: 'start' }] };
  const validation = validatePack(pack);
  if (!validation.ok) throw new Error(JSON.stringify(validation.problems));
  return pack;
}

function randomCommand(random: Random, pack: ScenarioPack): ScenarioCommand {
  const eventId = random.pick(pack.events).id;
  return random.pick<() => ScenarioCommand>([
    () => ({ type: 'hold', eventId }),
    () => ({ type: 'hold', eventId: 'all' }),
    () => ({ type: 'release', eventId }),
    () => ({ type: 'release' }),
    () => ({ type: 'release' }),
    () => ({ type: 'fire', eventId }),
    () => ({ type: 'skip', eventId, reason: 'x' }),
    () => ({ type: 'answer-fact', factId: 'freeze' }),
    () => ({ type: 'deflect', castId: 'ines' }),
    () => ({ type: 'set-pace', factor: random.pick([0.3, 1, 1.25, 2.7]), reason: 'x' }),
    () => (random() < 0.1 ? { type: 'end' } : { type: 'start' }),
  ])();
}

/** Plays a random round to the end of its hour or so, and answers with it. */
function randomRound(seed: number, eachStep?: (round: TestRound, random: Random) => void): TestRound {
  const random = seeded(seed);
  const round = new TestRound(randomPack(random));
  if (random() < 0.8) round.command({ type: 'start' });
  for (let step = 0; step < 60; step += 1) {
    round.pass(random() * 2.5);
    if (random() < 0.8) round.tick();
    if (random() < 0.3) round.command(randomCommand(random, round.pack));
    if (random() < 0.3) round.append({ kind: random.pick(['asset.opened', 'edit', 'focus', 'something.else']), ref: random.pick(['deck', 'notes']), actor: random.pick([PARTICIPANT, LEAD]) });
    // A second server that decided to fire a moment ago and writes it down now, whatever has happened since.
    if (random() < 0.2) round.append({ kind: 'scenario.event-fired', ref: random.pick(round.pack.events).id, actor: SYSTEM });
    eachStep?.(round, random);
  }
  return round;
}

const seeds = Array.from({ length: ROUNDS }, (_, index) => index + 1);
const settledIn = (state: ScenarioState): Map<string, number> => (
  new Map(state.events.flatMap(({ event, settled }) => (settled ? [[event.id, settled.seq] as const] : [])))
);

it('reduces every prefix of any log, and an event that has happened stays as it happened', () => {
  let fired = 0;
  for (const seed of seeds) {
    const { pack, log } = randomRound(seed);
    let before = new Map<string, number>();
    let minute = 0;
    for (let length = 0; length <= log.length; length += 1) {
      const state = reduceScenario(pack, log.slice(0, length), log[length - 1]?.at ?? START);
      const now = settledIn(state);
      for (const [id, seq] of before) expect(now.get(id)).toBe(seq);
      for (const event of dueEvents(state)) expect(now.has(event.id)).toBe(false);
      expect(state.clock.minute).toBeGreaterThanOrEqual(minute);
      before = now;
      minute = state.clock.minute;
      participantView(pack, state);
    }
    fired += before.size;
  }
  // The rounds are worth something only if things happen in them.
  expect(fired).toBeGreaterThan(ROUNDS * 2);
});

it('answers the same for a log that arrives twice and in any order', () => {
  for (const seed of seeds) {
    const { pack, log, now } = randomRound(seed);
    const random = seeded(seed * 7919);
    const twice: SessionLogEntry[] = [...log, ...log.filter(() => random() < 0.5)]
      .map((entry) => ({ entry: JSON.parse(JSON.stringify(entry)) as SessionLogEntry, order: random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ entry }) => entry);
    expect(reduceScenario(pack, twice, now)).toEqual(reduceScenario(pack, log, now));
  }
});

it('writes at most one firing of an event through commands, however often it is asked', () => {
  for (const seed of seeds) {
    const { pack } = randomRound(seed);
    const round = new TestRound(pack);
    const random = seeded(seed);
    round.command({ type: 'start' });
    for (let step = 0; step < 80; step += 1) {
      round.pass(random()).tick();
      round.command(randomCommand(random, pack));
    }
    const firings = round.log.filter(({ kind }) => kind === 'scenario.event-fired').map(({ ref }) => ref);
    expect(new Set(firings).size).toBe(firings.length);
  }
});

it('agrees with itself: a command that is refused would have changed nothing had it been logged', () => {
  const kinds: Record<string, string> = {
    start: 'scenario.started', hold: 'scenario.event-held', release: 'scenario.event-released',
    fire: 'scenario.event-fired', skip: 'scenario.event-skipped',
  };
  let refused = 0;
  let accepted = 0;
  for (const seed of seeds) {
    randomRound(seed, (round, random) => {
      const command = randomCommand(random, round.pack);
      if (!(command.type in kinds)) return;
      const { state } = round;
      const answer = commandToEntry(state, command, LEAD);
      const ref = 'eventId' in command ? command.eventId : undefined;
      const forced = { kind: kinds[command.type], ref: ref ?? 'all', actor: LEAD, seq: round.log.length + 1, at: round.now };
      const after = reduceScenario(round.pack, [...round.log, forced], round.now);
      if (answer.ok) {
        accepted += 1;
        expect(after).not.toEqual(state);
      } else {
        refused += 1;
        expect(after).toEqual(state);
      }
    });
  }
  expect(Math.min(refused, accepted)).toBeGreaterThan(200);
});

it('never takes working time away: an event after another comes at least its minutes later, unless a person fired it', () => {
  let checked = 0;
  for (const seed of seeds) {
    const random = seeded(seed);
    const round = new TestRound(randomPack(random));
    round.command({ type: 'start' });
    for (let step = 0; step < 80; step += 1) {
      round.pass(random() * 2).tick();
      const command = randomCommand(random, round.pack);
      if (command.type !== 'fire' && random() < 0.3) round.command(command);
    }
    const { events } = round.state;
    for (const { event, settled, status } of events) {
      if (status !== 'fired' || !settled || !('after' in event.when)) continue;
      const { after, minutes } = event.when;
      const before = events.find((other) => other.event.id === after)?.settled;
      expect(settled.minute - before!.minute).toBeGreaterThanOrEqual(minutes - 1e-6);
      expect((settled.at - before!.at) / MINUTE).toBeGreaterThanOrEqual(minutes * 0.3 - 1e-6);
      checked += 1;
    }
  }
  expect(checked).toBeGreaterThan(100);
});
