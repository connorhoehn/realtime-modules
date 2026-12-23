// Who wants to speak: a due line of the pack and an answer somebody has raise a
// hand, and the lead lets one in, puts it off, or asks whether anyone else has
// something to say.

import { participantView } from '../../src/scenario';
import { fixturePack, PARTICIPANT, SYSTEM, TestRound } from './support';

const QUESTION = 'When is the freeze?';

class Table extends TestRound {
  constructor() {
    super(fixturePack());
    this.command({ type: 'start' });
  }

  raise(ref: string, data: Record<string, unknown>): this {
    this.append({ kind: 'cast.hand', actor: SYSTEM, ref, data });
    return this;
  }

  get hands(): string[] {
    return this.state.hands.map(({ id }) => id);
  }

  /** At minute 1, with the opening said, and Ines asked about the freeze. */
  static asked(): Table {
    const round = new Table();
    round.command({ type: 'fire', eventId: 'open' });
    return round.pass(1).raise('ines', { factId: 'freeze', why: 'asked', question: QUESTION }) as Table;
  }
}

describe('a planned line', () => {
  it('raises a hand when it is due, with the words, and goes when it was said', () => {
    const round = new Table();
    expect(round.state.hands).toEqual([
      { id: 'event:open', castId: 'ines', text: 'Good morning. We have half an hour.', eventId: 'open', why: 'planned', upMinute: 0, waits: false },
    ]);
    round.command({ type: 'fire', eventId: 'open' });
    expect(round.hands).toEqual([]);
  });

  it('waits for the lead when the pack says the lead times it', () => {
    const round = new Table();
    round.command({ type: 'fire', eventId: 'open' });
    round.append({ kind: 'asset.opened', actor: PARTICIPANT, ref: 'deck' });
    expect(round.state.hands).toMatchObject([{ id: 'event:cost', waits: true }]);
  });

  it('comes back after the minutes the lead gave it, and what follows it moves along', () => {
    const round = new Table();
    round.pass(12.5);
    expect(round.hands).toEqual(['event:open', 'event:budget-lands']);
    round.command({ type: 'later', eventId: 'budget-lands', minutes: 2 });
    expect(round.hands).toEqual(['event:open']);
    expect(round.event('react')).toMatchObject({ status: 'pending', dueMinute: 19.5 });
    round.pass(2);
    expect(round.hands).toEqual(['event:open', 'event:budget-lands']);
  });

  it('is no hand when nobody of the cast says it: that one is the lead’s own', () => {
    const round = new Table();
    round.pass(25);
    expect(round.event('close').status).toBe('due');
    expect(round.hands).not.toContain('event:close');
  });
});

describe('an answer', () => {
  it('comes before the planned lines, with what was asked', () => {
    const round = Table.asked();
    round.pass(11);
    expect(round.state.hands).toMatchObject([
      { id: 'fact:freeze', castId: 'ines', factId: 'freeze', why: 'asked', question: QUESTION, upMinute: 1, waits: false },
      { id: 'event:budget-lands' },
    ]);
  });

  it('goes when it was given, when the lead passes on it, and when somebody is asked by name', () => {
    const given = Table.asked();
    given.command({ type: 'answer-fact', factId: 'freeze' });
    expect(given.hands).toEqual([]);

    const passed = Table.asked();
    expect(passed.command({ type: 'pass', factId: 'freeze' })).toBeUndefined();
    expect(passed.hands).toEqual([]);
    expect(passed.command({ type: 'pass', factId: 'freeze' })).toMatch(/any more/);

    const named = Table.asked();
    named.command({ type: 'ask-in', castId: 'tom' }, PARTICIPANT);
    expect(named.hands).toEqual([]);
  });

  it('raises nothing when it was told before, or is not theirs to tell', () => {
    const told = Table.asked();
    told.command({ type: 'answer-fact', factId: 'freeze' });
    expect(told.raise('ines', { factId: 'freeze', why: 'asked' }).hands).toEqual([]);
    expect(new Table().raise('tom', { factId: 'freeze', why: 'asked' }).hands).toEqual(['event:open']);
  });
});

describe('"Anyone else?"', () => {
  it('says whether a hand was up, and somebody may bring a planned line early', () => {
    const round = new Table();
    round.command({ type: 'fire', eventId: 'open' });
    round.pass(10).command({ type: 'ask-around' });
    expect(round.state.askedAround).toMatchObject({ found: false, set: { minute: 10 } });

    round.raise('tom', { eventId: 'budget-lands', why: 'more' });
    expect(round.state.hands).toMatchObject([{ id: 'event:budget-lands', why: 'more', upMinute: 10 }]);
    round.command({ type: 'ask-around' });
    expect(round.state.askedAround).toMatchObject({ found: true });
    // Once it is due it is still one hand.
    expect((round.pass(3) as Table).hands).toEqual(['event:budget-lands']);
    round.command({ type: 'fire', eventId: 'budget-lands' });
    expect(round.hands).toEqual([]);
  });
});

it('has no hands while the round stands still, and none of it reaches the participant', () => {
  const round = Table.asked();
  const seen = JSON.stringify(participantView(round.pack, round.state));
  expect(seen).not.toContain('freeze');
  expect(seen).not.toContain('hand');
  expect(round.command({ type: 'pass', factId: 'freeze' }, PARTICIPANT)).toBe('Only the lead can do that.');
  expect(round.command({ type: 'ask-around' }, PARTICIPANT)).toBe('Only the lead can do that.');
  round.command({ type: 'hold', eventId: 'all' });
  expect(round.hands).toEqual([]);
  round.command({ type: 'release' });
  expect(round.hands).toEqual(['fact:freeze']);
  round.command({ type: 'end' });
  expect(round.hands).toEqual([]);
});
