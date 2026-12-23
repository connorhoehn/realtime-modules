// What a director proposes (a model, or rules of a host's): a teammate's words, a
// question, a change of the pack's. The lead decides, and nobody else hears of it.

import { participantView, type ScenarioPack } from '../../src/scenario';
import { fixturePack, PARTICIPANT, SYSTEM, TestRound } from './support';

const DEPLOY = { id: 'deploy', when: { at: 20 }, does: 'change', text: 'Tom deploys api-2', run: './shop deploy api-2', mode: 'cue', required: false };
const WORDS = 'I would look at the second list before you go on.';

class Table extends TestRound {
  constructor() {
    const pack = fixturePack();
    super({ ...pack, events: [...pack.events, DEPLOY as ScenarioPack['events'][number]] });
    this.command({ type: 'start' });
    this.command({ type: 'fire', eventId: 'open' });
  }

  propose(kind: 'cast.hand' | 'scenario.decision-raised' | 'scenario.change-offered', ref: string, data: Record<string, unknown> = {}): this {
    this.append({ kind, actor: SYSTEM, ref, data: { by: 'model', ...data } });
    return this;
  }
}

describe('words that are not in the pack', () => {
  it('are a hand that waits for the lead, and the participant hears them once somebody was let say them', () => {
    const round = new Table().propose('cast.hand', 'tom', { words: WORDS, why: 'more' });
    const [hand] = round.state.hands;
    expect(hand).toEqual({ id: expect.stringMatching(/^own:\d+$/), castId: 'tom', text: WORDS, why: 'more', upMinute: 0, waits: true, by: 'model' });
    expect(JSON.stringify(participantView(round.pack, round.state))).not.toContain(WORDS);
    expect(round.command({ type: 'let-say', handId: hand!.id }, PARTICIPANT)).toBe('Only the lead can do that.');
    expect(round.command({ type: 'let-say', handId: hand!.id })).toBeUndefined();
    expect(round.state.hands).toEqual([]);
    expect(participantView(round.pack, round.state).said).toMatchObject([{ castId: 'tom', text: WORDS }]);
    expect(round.command({ type: 'let-say', handId: hand!.id })).toMatch(/any more/);
  });

  it('are kept back by "pass", and are never of somebody who is not in the cast', () => {
    const round = new Table().propose('cast.hand', 'tom', { words: WORDS });
    expect(round.command({ type: 'pass', handId: round.state.hands[0]!.id })).toBeUndefined();
    expect(round.state.hands).toEqual([]);
    expect(round.propose('cast.hand', 'nobody', { words: WORDS }).state.hands).toEqual([]);
    expect(round.propose('cast.hand', 'tom', { words: '  ' }).state.hands).toEqual([]);
  });

  it('are not said without the lead', () => {
    const round = new Table().propose('cast.hand', 'tom', { words: WORDS });
    round.append({ kind: 'cast.said', actor: SYSTEM, ref: 'tom', data: { text: WORDS } });
    round.append({ kind: 'cast.said', actor: SYSTEM, ref: 'tom', data: { text: WORDS, hand: 'own:0' } });
    expect(round.state.said).toEqual([]);
    expect(round.state.hands).toHaveLength(1);
  });
});

it('a fact or a planned line of the pack that a director puts forward waits too', () => {
  const round = new Table().propose('cast.hand', 'ines', { factId: 'freeze', why: 'asked' });
  expect(round.state.hands).toMatchObject([{ id: 'fact:freeze', by: 'model', waits: true }]);
  expect(round.command({ type: 'let-say', handId: 'fact:freeze' })).toMatch(/words of the pack/);
  round.propose('cast.hand', 'tom', { eventId: 'budget-lands', why: 'more' });
  expect(round.state.hands).toMatchObject([{ id: 'event:budget-lands', by: 'model', waits: true }]);
  expect(round.command({ type: 'pass', handId: 'event:budget-lands' })).toBeUndefined();
  expect(round.state.hands).toEqual([]);
  // It still comes at its own minute, and a planned hand is not passed on.
  expect((round.pass(13) as Table).state.hands).toMatchObject([{ id: 'event:budget-lands', why: 'planned' }]);
  expect(round.command({ type: 'pass', handId: 'event:budget-lands' })).toMatch(/any more/);
});

it('a question of its own is asked or passed on like one of the pack', () => {
  const round = new Table().propose('scenario.decision-raised', 'own-1', { text: 'Why the second list?', because: 2 });
  expect(round.state.decisions).toMatchObject([{ id: 'own-1', ask: 'Why the second list?', because: 2, by: 'model', status: 'open' }]);
  round.command({ type: 'ask-decision', decisionId: 'own-1' });
  expect(round.state.decisions).toMatchObject([{ status: 'asked' }]);
});

describe('a change of the pack’s before its minute', () => {
  it('is offered to the lead, who makes it or does not', () => {
    const round = new Table().propose('scenario.change-offered', 'deploy');
    expect(round.event('deploy')).toMatchObject({ status: 'pending', offered: { by: 'model' } });
    expect(round.command({ type: 'pass-change', eventId: 'deploy' })).toBeUndefined();
    expect(round.event('deploy').offered).toBeUndefined();
    expect(round.event('deploy')).toMatchObject({ status: 'pending', dueMinute: 20 });
    expect(round.command({ type: 'pass-change', eventId: 'deploy' })).toMatch(/any more/);
    round.propose('scenario.change-offered', 'deploy').command({ type: 'fire', eventId: 'deploy' });
    expect(round.event('deploy')).toMatchObject({ status: 'fired' });
    expect(round.event('deploy').offered).toBeUndefined();
  });

  it('is only ever one that the pack has', () => {
    expect(new Table().propose('scenario.change-offered', 'budget-lands').event('budget-lands').offered).toBeUndefined();
    const nobody = new Table();
    nobody.append({ kind: 'scenario.change-offered', actor: SYSTEM, ref: 'deploy' });
    expect(nobody.event('deploy').offered).toBeUndefined();
  });
});
