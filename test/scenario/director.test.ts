// The round's clock and what the lead can do to it, on a pack that rehearses a
// meeting: nothing in the engine is about interviews.

import { comparability, reduceScenario, type ScenarioPack } from '../../src/scenario';
import { fixturePack, LEAD, PARTICIPANT, START, TestRound } from './support';

const started = (pack: ScenarioPack = fixturePack()): TestRound => {
  const round = new TestRound(pack);
  round.command({ type: 'start' });
  return round;
};
const statuses = (round: TestRound): Record<string, string> => (
  Object.fromEntries(round.state.events.map(({ event, status }) => [event.id, status]))
);

describe('the clock', () => {
  it('stands still until the start', () => {
    const round = new TestRound(fixturePack()).pass(20);
    expect(round.state).toMatchObject({ status: 'waiting', clock: { minute: 0, running: false } });
    expect(round.tick()).toEqual([]);
    expect(round.event('budget-lands')).toMatchObject({ status: 'pending', dueMinute: 12 });
  });

  it('fires events at their minute, and events after another from when that one fired', () => {
    const round = started();
    expect(round.tick()).toEqual(['open']);
    expect(round.play(11.75)).toEqual([]);
    expect(round.play(0.25)).toEqual(['budget-lands']);
    expect(round.event('react')).toMatchObject({ status: 'pending', plannedMinute: 17, dueMinute: 17 });
    expect(round.play(4.75)).toEqual([]);
    expect(round.play(0.25)).toEqual(['react']);
    expect(round.play(8)).toEqual(['close']);
  });

  it('gives everything that came due while no server ran, the longest due first', () => {
    const round = started().pass(26);
    expect(round.tick()).toEqual(['open', 'budget-lands', 'close']);
    // react counts from the minute its event really fired, not from when it should have.
    expect(round.event('react').dueMinute).toBe(31);
  });

  it('runs on past the planned length: only a person ends a round', () => {
    const round = started().pass(45);
    expect(round.state).toMatchObject({ status: 'running', clock: { minute: 45 } });
    round.command({ type: 'end' });
    expect(round.pass(10).state).toMatchObject({ status: 'ended', clock: { minute: 45, running: false } });
    expect(round.tick()).toEqual([]);
  });
});

describe('triggers and cues', () => {
  it('waits for the participant to open the file, then for the lead', () => {
    const round = started();
    round.play(3);
    expect(round.event('cost').status).toBe('pending');
    expect(round.event('cost').dueMinute).toBeUndefined();
    round.append({ kind: 'asset.opened', ref: 'budget', actor: PARTICIPANT });
    round.append({ kind: 'asset.opened', ref: 'deck', actor: LEAD });
    expect(round.event('cost').status).toBe('pending');
    round.append({ kind: 'asset.opened', ref: 'deck', actor: PARTICIPANT });
    expect(round.event('cost')).toMatchObject({ status: 'due', dueMinute: 3 });
    expect(round.play(2)).toEqual([]);
    expect(round.command({ type: 'fire', eventId: 'cost' })).toBeUndefined();
    expect(round.event('cost')).toMatchObject({ status: 'fired', settled: { minute: 5, by: LEAD } });
  });

  it('takes a kind alone, and a ref with colons in it', () => {
    const pack = fixturePack();
    pack.events[1].when = { on: 'edit' };
    pack.events[4].when = { on: 'edit:notes:page-2' };
    const round = started(pack);
    round.append({ kind: 'edit', ref: 'notes:page-1', actor: PARTICIPANT });
    expect(statuses(round)).toMatchObject({ cost: 'due', close: 'pending' });
    round.append({ kind: 'edit', ref: 'notes:page-2', actor: PARTICIPANT });
    expect(statuses(round)).toMatchObject({ close: 'due' });
  });

  it('waits for a step before code to be accepted, whoever accepts it', () => {
    const pack = fixturePack();
    pack.events[1].when = { on: 'agent.step:spec/intent.md' };
    pack.events[4].when = { on: 'agent.step:spec/plan.md' };
    const round = started(pack);
    round.append({ kind: 'agent.step', ref: 'spec/tasks.md', actor: PARTICIPANT, data: { action: 'accepted' } });
    expect(statuses(round)).toMatchObject({ cost: 'pending', close: 'pending' });
    round.append({ kind: 'agent.step', ref: 'spec/intent.md', actor: PARTICIPANT, data: { action: 'accepted' } });
    expect(statuses(round)).toMatchObject({ cost: 'due', close: 'pending' });
    round.append({ kind: 'agent.step', ref: 'spec/plan.md', actor: LEAD, data: { action: 'accepted' } });
    expect(statuses(round)).toMatchObject({ close: 'due' });
  });
});

describe('holds', () => {
  it('stops one event and moves it back by as long as it was held, with the events after it', () => {
    const round = started();
    round.play(10);
    round.command({ type: 'hold', eventId: 'budget-lands', reason: 'mid-thought' });
    expect(round.play(6)).toEqual([]);
    expect(round.event('budget-lands')).toMatchObject({ status: 'held', dueMinute: 18, plannedMinute: 12 });
    // Two of its twelve minutes were left, so it comes two minutes after the release.
    round.command({ type: 'release', eventId: 'budget-lands' });
    expect(round.play(1.75)).toEqual([]);
    expect(round.play(0.25)).toEqual(['budget-lands']);
    expect(round.event('react').dueMinute).toBe(23);
    expect(round.event('close').dueMinute).toBe(25);
  });

  it('keeps an event that was already due, and lets it go at once on release', () => {
    const round = started();
    round.append({ kind: 'asset.opened', ref: 'deck', actor: PARTICIPANT });
    round.play(5);
    round.command({ type: 'hold', eventId: 'cost' });
    round.play(5);
    expect(round.event('cost').status).toBe('held');
    round.command({ type: 'release', eventId: 'cost' });
    expect(round.event('cost')).toMatchObject({ status: 'due', dueMinute: 0 });
  });

  it('holds the whole round: its clock stops, and nobody loses working time', () => {
    const round = started();
    round.play(10);
    round.command({ type: 'hold', eventId: 'all', reason: 'the call dropped' });
    expect(round.play(30)).toEqual([]);
    expect(round.state).toMatchObject({ status: 'held', clock: { minute: 10, running: false } });
    expect(new Set(Object.values(statuses(round)))).toEqual(new Set(['fired', 'held']));
    round.command({ type: 'release' });
    expect(round.play(2)).toEqual(['budget-lands']);
    expect(comparability(round.state)).toMatchObject({ late: [], pauses: [{ minutes: 30, from: { reason: 'the call dropped' } }] });
  });

  it('keeps an event held by itself on hold when the round goes on', () => {
    const round = started();
    round.command({ type: 'hold', eventId: 'budget-lands' });
    round.command({ type: 'hold', eventId: 'all' });
    round.command({ type: 'release' });
    expect(statuses(round)).toMatchObject({ 'budget-lands': 'held', react: 'pending' });
    expect(round.command({ type: 'release' })).toBe('The round is not on hold. "budget-lands" is held alone; release it by name.');
  });
});

describe('pace', () => {
  it('stretches what is left and keeps what has passed', () => {
    const round = started();
    round.play(4);
    round.command({ type: 'set-pace', factor: 1.5, reason: 'agreed extra time' });
    // Eight minutes of the pack were left before the budget lands: twelve by the wall clock.
    expect(round.play(11.75)).toEqual([]);
    expect(round.play(0.25)).toEqual(['budget-lands']);
    expect(comparability(round.state)).toMatchObject({ late: [], paces: [{ factor: 1.5, set: { reason: 'agreed extra time', minute: 4 } }] });
  });

  it('can be set before the start', () => {
    const round = new TestRound(fixturePack());
    expect(round.command({ type: 'set-pace', factor: 2, reason: 'agreed extra time' })).toBeUndefined();
    round.pass(60).command({ type: 'start' });
    expect(round.play(23)).toEqual(['open']);
    expect(round.play(1)).toEqual(['budget-lands']);
  });
});

describe('skipping and firing by hand', () => {
  it('lets the events after a skipped one go on from the skip', () => {
    const round = started();
    round.play(6);
    round.command({ type: 'skip', eventId: 'budget-lands', reason: 'they found it already' });
    expect(round.play(5)).toEqual(['react']);
    expect(comparability(round.state).skipped).toEqual([{ eventId: 'budget-lands', required: true, reason: 'they found it already' }]);
  });

  it('counts the first of two servers that fire the same event, and says which entry it was', () => {
    const round = started().pass(12);
    const first = round.append({ kind: 'scenario.event-fired', ref: 'budget-lands', actor: { kind: 'system', id: 'server-a' } });
    round.pass(1).append({ kind: 'scenario.event-fired', ref: 'budget-lands', actor: { kind: 'system', id: 'server-b' } });
    expect(round.event('budget-lands').settled).toMatchObject({ seq: first.seq, minute: 12, by: { id: 'server-a' } });
    expect(round.event('react').dueMinute).toBe(17);
  });
});

describe('commands that cannot be', () => {
  const refusal = (round: TestRound, command: unknown): string | undefined => round.command(command as never);

  it('before the start and after the end', () => {
    const round = new TestRound(fixturePack());
    for (const command of [{ type: 'hold', eventId: 'all' }, { type: 'fire', eventId: 'open' }, { type: 'end' }]) {
      expect(refusal(round, command)).toBe('The round has not started yet.');
    }
    round.command({ type: 'start' });
    expect(refusal(round, { type: 'start' })).toBe('The round has already started.');
    round.command({ type: 'end' });
    for (const command of [{ type: 'start' }, { type: 'release' }, { type: 'answer-fact', factId: 'freeze' }, { type: 'set-pace', factor: 2, reason: 'x' }]) {
      expect(refusal(round, command)).toBe('The round has ended, so nothing more can happen in it.');
    }
  });

  it('on events, facts and characters', () => {
    const round = started();
    round.tick();
    expect(refusal(round, { type: 'fire', eventId: 'open' })).toBe('The event "open" has already happened.');
    expect(refusal(round, { type: 'fire', eventId: 'nope' })).toBe('There is no event "nope" in this pack.');
    expect(refusal(round, { type: 'fire' })).toBe('There is no event "undefined" in this pack.');
    expect(refusal(round, { type: 'skip', eventId: 'react', reason: '  ' })).toContain('is required');
    expect(refusal(round, { type: 'skip', eventId: 'close' })).toBeUndefined();
    expect(refusal(round, { type: 'fire', eventId: 'close' })).toBe('The event "close" was skipped.');
    expect(refusal(round, { type: 'hold', eventId: 'react' })).toBeUndefined();
    expect(refusal(round, { type: 'hold', eventId: 'react' })).toBe('The event "react" is already on hold.');
    expect(refusal(round, { type: 'release', eventId: 'cost' })).toBe('The event "cost" is not on hold by itself.');
    expect(refusal(round, { type: 'release', eventId: 'react' })).toBeUndefined();
    expect(refusal(round, { type: 'release' })).toBe('Nothing is on hold.');
    expect(refusal(round, { type: 'answer-fact', factId: 'nope' })).toBe('There is no fact "nope" in this pack.');
    expect(refusal(round, { type: 'deflect', castId: 'nope' })).toBe('There is no "nope" in the cast.');
    expect(refusal(round, { type: 'deflect', castId: 'tom' })).toBe('The pack gives "tom" no way to say they do not know.');
  });

  it('with a pace that is a slip, no reason, or a shape no page would send', () => {
    const round = started();
    for (const factor of [0, -1, 125, NaN, '2', undefined]) {
      expect(refusal(round, { type: 'set-pace', factor, reason: 'x' })).toContain('above 0 and at most 10');
    }
    expect(refusal(round, { type: 'set-pace', factor: 1.25 })).toContain('Say why');
    for (const command of [{ type: 'constructor' }, {}, null, 'start']) {
      expect(refusal(round, command)).toContain('There is no command');
    }
  });
});

describe('facts and deflections', () => {
  it('says the stored ways of not knowing in turn, and the same ones on a replay', () => {
    const round = started();
    const said = [0, 1, 2].map(() => {
      round.command({ type: 'deflect', castId: 'ines' });
      return round.log.at(-1)?.data?.index;
    });
    expect(said).toEqual([0, 1, 0]);
    expect(round.state.cast).toEqual([{ castId: 'ines', name: 'Ines', nextDeflection: 1 }, { castId: 'tom', name: 'Tom' }]);
  });

  it('keeps each time somebody said they do not know, with its moment and who asked for it', () => {
    const round = started();
    round.command({ type: 'deflect', castId: 'ines' });
    round.pass(4).command({ type: 'deflect', castId: 'ines' });
    expect(round.state.deflections).toEqual([
      { castId: 'ines', index: 0, said: expect.objectContaining({ minute: 0 }) },
      { castId: 'ines', index: 1, said: expect.objectContaining({ minute: 4, seq: round.log.at(-1)!.seq }) },
    ]);
  });

  it('keeps the first time a fact was told, and lets it be told again', () => {
    const round = started();
    round.command({ type: 'answer-fact', factId: 'freeze' });
    expect(round.pass(4).command({ type: 'answer-fact', factId: 'freeze' })).toBeUndefined();
    expect(round.state.facts).toEqual([expect.objectContaining({ factId: 'freeze', answered: expect.objectContaining({ minute: 0 }) })]);
  });
});

describe('comparability', () => {
  it('says what was faced, late, early, held and skipped', () => {
    const round = started();
    round.tick();
    round.append({ kind: 'asset.opened', ref: 'deck', actor: PARTICIPANT });
    round.play(10);
    round.command({ type: 'fire', eventId: 'cost' });
    round.command({ type: 'hold', eventId: 'budget-lands', reason: 'mid-thought' });
    round.play(8);
    round.command({ type: 'release', eventId: 'budget-lands' });
    round.play(2);
    round.command({ type: 'fire', eventId: 'react' });
    expect(comparability(round.state)).toMatchObject({
      comparable: true,
      required: 4,
      faced: 4,
      notFaced: [],
      late: [{ eventId: 'cost', minutes: 10 }, { eventId: 'budget-lands', minutes: 8 }],
      early: [{ eventId: 'react', minutes: 5 }],
      held: [{ eventId: 'budget-lands', holds: [{ minutes: 8, from: { reason: 'mid-thought', by: LEAD } }] }],
      skipped: [],
    });
  });

  it('is not comparable without a required event, skipped or never reached', () => {
    const round = started();
    round.play(13);
    round.command({ type: 'skip', eventId: 'cost', reason: 'no time' });
    round.command({ type: 'end' });
    expect(comparability(round.state)).toMatchObject({ comparable: false, required: 4, faced: 2, notFaced: ['cost', 'react'] });
  });
});

it('puts a log from two servers whose clocks disagree on one clock that never goes back', () => {
  const round = started();
  round.pass(10).append({ kind: 'scenario.event-held', ref: 'all', actor: LEAD });
  round.pass(-1).append({ kind: 'scenario.event-released', ref: 'all', actor: LEAD });
  expect(round.state).toMatchObject({ status: 'running', clock: { minute: 10, at: START + 10 * 60_000 } });
  expect(reduceScenario(round.pack, round.log, START).clock.minute).toBe(10);
});
