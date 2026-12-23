// The quiet beginning of a round, questions about what the participant just
// did, and what can be run or changed in the workspace.

import { newlySeen, packFromFiles, participantView, reduceScenario, validatePack, type ScenarioPack, type SessionLogDraft } from '../../src/scenario';
import { filesOf, fixturePack, LEAD, PARTICIPANT, SYSTEM, TestRound } from './support';

const base = fixturePack();
const PACK: ScenarioPack = {
  ...base,
  minutes: 40,
  surfaces: ['workspace', ...base.surfaces],
  workspace: { image: 'debug', files: [], runs: [{ id: 'night', title: 'One night', command: './depot run thursday' }] },
  groundwork: {
    says: 'Take your time, and tell me what you see.',
    atMost: 10,
    steps: [
      { id: 'crash', text: 'Make it crash', done: { run: 'depot run', prints: 'segmentation fault' } },
      { id: 'plan', text: 'Say what you will try first', done: { edits: 'plan.md' } },
    ],
  },
  panelOnly: {
    ...base.panelOnly,
    decisions: [
      { id: 'why-this', when: { edits: 'src/', by: 'participant' }, ask: 'What else could you have changed here?', competencyId: 'clarity' },
      { id: 'who-checked', when: { edits: 'src/', by: 'agent' }, ask: 'How do you know this change is right?', competencyId: 'clarity' },
    ],
  },
};

const crash: SessionLogDraft = { kind: 'run', actor: PARTICIPANT, ref: 'terminal', data: { command: './depot run thursday', output: 'segmentation fault at scan 900' } };
const plan: SessionLogDraft = { kind: 'edit', actor: PARTICIPANT, ref: 'plan.md' };
const mend: SessionLogDraft = { kind: 'edit', actor: PARTICIPANT, ref: 'src/sorter.cpp' };
const agentMend: SessionLogDraft = { kind: 'agent.action', actor: { kind: 'agent', id: 'agent' }, ref: 'src/sorter.cpp', data: { stage: 'write', ok: true } };

class Ground extends TestRound {
  constructor(pack = PACK) {
    super(pack);
    this.command({ type: 'start' });
  }

  /** The participant (or their agent) does this, and the host looks. */
  sees(...drafts: SessionLogDraft[]): this {
    for (const draft of drafts) this.append(draft);
    for (const draft of newlySeen(this.pack, this.state, this.log)) this.append(draft);
    return this;
  }

  get done(): string[] {
    return this.state.groundwork!.steps.filter((step) => step.done).map(({ id }) => id);
  }

  due(id: string): number | undefined {
    return this.state.events.find(({ event }) => event.id === id)!.dueMinute;
  }
}

it('is a pack that may be played', () => {
  expect(validatePack(PACK)).toEqual({ ok: true, pack: PACK });
});

describe('groundwork', () => {
  it('lets no line come due and nobody raise a hand before it is over', () => {
    const round = new Ground();
    expect(round.play(9)).toEqual([]);
    round.append({ kind: 'cast.hand', actor: SYSTEM, ref: 'ines', data: { factId: 'freeze', why: 'asked' } });
    expect(round.state.hands).toEqual([]);
    expect(round.command({ type: 'ask-around' })).toBe('The team is not in yet. Bring them in first.');
    expect(round.state.groundwork).toMatchObject({ atMost: 10 });
    expect(round.state.groundwork!.over).toBeUndefined();
  });

  it('ticks a step when the log shows it, once, and is over with the last one', () => {
    const round = new Ground();
    round.pass(3).append(crash);
    round.sees();
    round.sees(crash);
    expect(round.done).toEqual(['crash']);
    expect(round.log.filter(({ kind }) => kind === 'scenario.step-done')).toHaveLength(1);
    round.pass(4);
    round.sees(plan);
    expect(round.state.groundwork!.over).toEqual({ minute: 7, by: 'steps' });
  });

  it('is what the pack\'s times count from', () => {
    const round = new Ground();
    expect(round.due('budget-lands')).toBe(22); // at 12, when the groundwork takes as long as it may
    round.pass(7);
    round.sees(crash, plan);
    expect(round.due('budget-lands')).toBe(19);
    expect(round.tick()).toEqual(['open']);
    expect(round.play(11.5)).toEqual([]);
    expect(round.play(1)).toEqual(['budget-lands']);
  });

  it('ends when the lead brings the team in', () => {
    const round = new Ground();
    round.pass(5);
    expect(round.command({ type: 'bring-in' }, PARTICIPANT)).toBe('Only the lead can do that.');
    expect(round.command({ type: 'bring-in' })).toBeUndefined();
    expect(round.state.groundwork!.over).toEqual({ minute: 5, by: 'lead' });
    expect(round.command({ type: 'bring-in' })).toBe('The groundwork is over already.');
    expect(new TestRound(base).state.groundwork).toBeUndefined();
  });

  it('ends by the clock, whether or not anybody looked then', () => {
    const round = new Ground();
    round.pass(14);
    expect(round.state.groundwork!.over).toEqual({ minute: 10, by: 'time' });
    round.sees(crash, plan);
    expect(round.state.groundwork!.over).toEqual({ minute: 10, by: 'time' });
    expect(round.done).toEqual(['crash', 'plan']);
  });

  it('stands still while the round is on hold', () => {
    const round = new Ground();
    round.pass(8).command({ type: 'hold', eventId: 'all' });
    round.pass(20).command({ type: 'release' });
    expect(round.pass(1).state.groundwork!.over).toBeUndefined();
    expect(round.pass(1).state.groundwork!.over).toEqual({ minute: 10, by: 'time' });
  });

  it('keeps an event back that follows something the participant opened, or one the lead fired early', () => {
    const round = new Ground();
    round.pass(1).append({ kind: 'asset.opened', actor: PARTICIPANT, ref: 'deck' });
    round.command({ type: 'fire', eventId: 'budget-lands' });
    round.pass(6);
    expect(round.state.events.filter(({ status }) => status === 'due')).toEqual([]);
    round.command({ type: 'bring-in' });
    expect(round.state.hands.map(({ id }) => id)).toEqual(['event:open', 'event:cost']);
    expect(round.due('react')).toBe(12); // five minutes after 7, not after 1
  });

  it('gives the participant the list and nothing about how it is seen', () => {
    const round = new Ground();
    round.sees(crash);
    const view = participantView(PACK, round.state);
    expect(view.groundwork).toEqual({ steps: [{ id: 'crash', text: 'Make it crash', done: true }, { id: 'plan', text: 'Say what you will try first', done: false }], over: false });
    expect(JSON.stringify(view)).not.toMatch(/segmentation|Take your time|depot|could you have changed/);
    expect(participantView(PACK, new TestRound(PACK).state)).not.toHaveProperty('groundwork');
  });

  it('gives the same answer from the log in any order', () => {
    const round = new Ground();
    round.pass(2);
    round.sees(crash, plan, mend);
    expect(reduceScenario(PACK, [...round.log].reverse(), round.now)).toEqual(round.state);
  });
});

describe('a question about a decision', () => {
  it('comes up the first time something is seen, with the entry it is about', () => {
    const round = new Ground();
    round.pass(4);
    round.sees(mend).sees(mend);
    const because = round.log.find(({ ref }) => ref === 'src/sorter.cpp')!.seq;
    expect(round.state.decisions).toMatchObject([{ id: 'why-this', ask: 'What else could you have changed here?', because, status: 'open', raised: { minute: 4 } }]);
  });

  it('knows the participant\'s change from their agent\'s', () => {
    expect(new Ground().sees(agentMend).state.decisions.map(({ id }) => id)).toEqual(['who-checked']);
  });

  it('is asked or put aside once, by the lead', () => {
    const round = new Ground().sees(mend, agentMend);
    expect(round.command({ type: 'ask-decision', decisionId: 'why-this' }, PARTICIPANT)).toBe('Only the lead can do that.');
    expect(round.command({ type: 'ask-decision', decisionId: 'why-this' }, LEAD)).toBeUndefined();
    expect(round.command({ type: 'pass-decision', decisionId: 'who-checked' })).toBeUndefined();
    expect(round.state.decisions.map(({ status }) => status)).toEqual(['asked', 'passed']);
    expect(round.command({ type: 'pass-decision', decisionId: 'why-this' })).toBe('The question "why-this" was asked already.');
    expect(round.command({ type: 'ask-decision', decisionId: 'nope' })).toBe('There is no question "nope".');
  });

  it('may bring its own words, and needs some', () => {
    const round = new Ground();
    round.append({ kind: 'scenario.decision-raised', actor: SYSTEM, ref: 'own-1', data: { text: 'Why a deque?', because: 1 } });
    round.append({ kind: 'scenario.decision-raised', actor: SYSTEM, ref: 'own-2' });
    expect(round.state.decisions).toMatchObject([{ id: 'own-1', ask: 'Why a deque?', because: 1, status: 'open' }]);
  });

  it('comes up in no round that stands still or is over', () => {
    const round = new Ground();
    round.command({ type: 'hold', eventId: 'all' });
    expect(round.sees(mend).state.decisions).toEqual([]);
    round.command({ type: 'end' });
    expect(round.sees(mend).state.decisions).toEqual([]);
  });
});

describe('what the pack check says', () => {
  const problems = (change: Record<string, unknown>): string[] => {
    const result = validatePack({ ...PACK, ...change });
    return result.ok ? [] : result.problems.map(({ path, message }) => `${path}: ${message}`);
  };
  const deploy = { id: 'deploy', when: { at: 20 }, does: 'change', run: './shop deploy api-2', mode: 'auto', required: false };

  it('counts the groundwork in', () => {
    expect(problems({ minutes: 30 })).toEqual(['events[4].when: puts "close" at minute 35, after 10 of groundwork, and the round is 30 minutes long']);
    expect(problems({ minutes: 10, events: [] })).toContain('groundwork.atMost: is minute 10, and the round is 10 minutes long');
  });

  it('looks at every pattern and every id', () => {
    const steps = [{ id: 'a', text: 'A', done: { run: '(' } }, { id: 'a', text: 'B', done: { asks: 'nobody-knows' } }];
    expect(problems({ groundwork: { ...PACK.groundwork, steps } })).toEqual([
      'groundwork.steps[1].id: "a" is already the id at groundwork.steps[0].id; every id is used once',
      expect.stringMatching(/^groundwork\.steps\[0\]\.done\.run: "\(" is not a pattern/),
      expect.stringMatching(/^groundwork\.steps\[1\]\.done\.asks: "nobody-knows" is not a fact/),
    ]);
    const decisions = [{ id: 'b', when: { edits: 'src/' }, ask: 'Why?', competencyId: 'speed' }];
    expect(problems({ panelOnly: { ...PACK.panelOnly, decisions } })).toEqual([expect.stringMatching(/^panelOnly\.decisions\[0\]\.competencyId: "speed" is not a competency/)]);
  });

  it('takes a change in the workspace, with somebody\'s words when somebody makes it', () => {
    expect(problems({ events: [...PACK.events, deploy] })).toEqual([]);
    expect(problems({ events: [...PACK.events, { ...deploy, who: 'tom' }] })).toEqual(['events[5].text: is missing: "tom" makes this change, so say what they tell the participant']);
    expect(problems({ events: [...PACK.events, { ...deploy, does: 'checkpoint', text: 'So?' }] })).toEqual([expect.stringMatching(/^events\[5\]\.run: is only for an event with "does": "change"/)]);
    expect(problems({ workspace: undefined, events: [...PACK.events, deploy] })).toEqual(['events[5].does: changes something in the workspace, and the pack has none']);
  });

  it('never shows the participant the command of a change, nor what the lead reads of it', () => {
    const round = new Ground({ ...PACK, events: [...PACK.events, { ...deploy, text: 'A server is deployed' } as ScenarioPack['events'][number]] });
    round.command({ type: 'fire', eventId: 'deploy' });
    expect(participantView(round.pack, round.state).events).toEqual([{ id: 'deploy', at: round.now, does: 'change' }]);
  });
});

it('reads both files from a pack\'s folder', () => {
  const files = {
    ...filesOf('steering-rehearsal'),
    'groundwork.json': JSON.stringify({ says: 'Read it first.', atMost: 4, steps: [{ id: 'deck', text: 'Open the deck', done: { opens: 'deck' } }] }),
    'decisions.json': JSON.stringify([{ id: 'plain', when: { says: 'slip' }, ask: 'Why that word?', competencyId: 'clarity' }]),
  };
  const result = packFromFiles(files);
  expect(result).toMatchObject({ ok: true, pack: { groundwork: { atMost: 4 }, panelOnly: { decisions: [{ id: 'plain' }] } } });
});
