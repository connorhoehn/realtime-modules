// Characters who come in: a lead lets them in one at a time, they raise their
// points, and they leave. The pack is a small release drill.

import {
  castLines, comparability, packFilePaths, packFromFiles, packHash, participantView, releaseResult, validatePack,
  type ScenarioCommand, type ScenarioPack, type ScenarioState, type SessionLogActor,
} from '../../src/scenario';
import { filesOf, fixturePack, PARTICIPANT, SYSTEM, TestRound } from './support';

const RESULT = {
  ok: true, headline: 'Caught 9 of 10 circulars and threw away 2 real letters.', numbers: { caught: 9, missed: 1, lost: 2 },
  examples: [{ id: 'w-17', from: 'Orla Finch', subject: 'Forty chairs by Friday', text: 'Can you deliver forty chairs?', why: 'An order' }],
};
const cast = (id: string): SessionLogActor => ({ kind: 'cast', id });

class Drill extends TestRound {
  constructor(pack: ScenarioPack = fixturePack('release-drill')) {
    super(pack);
    this.command({ type: 'start' });
  }

  release(version: number, ok = true): this {
    this.append({ kind: 'release.made', actor: PARTICIPANT, data: { version, file: 'filter.ipynb', sha: `sha-${version}` } });
    this.append({ kind: 'release.ran', actor: SYSTEM, data: { version, ok, ...(ok ? { result: RESULT } : { problem: '`is_circular` is not defined' }) } });
    return this;
  }

  say(castId: string, text: string, points: string[] = [], from = 'model'): this {
    this.append({ kind: 'cast.said', actor: cast(castId), ref: castId, data: { text, points, from } });
    return this;
  }

  go(castId: string): this {
    this.append({ kind: 'cast.left', actor: cast(castId), ref: castId });
    return this;
  }

  /** In the room, at minute 14, with a release that ran. */
  static withOdile(): Drill {
    const round = new Drill();
    round.pass(12);
    round.release(1).pass(2);
    round.command({ type: 'let-in', eventId: 'odile-tried-it' });
    return round;
  }
}

const now = ({ stages }: ScenarioState): string[] => stages.filter(({ status }) => status === 'now').map(({ stage }) => stage.id);
const by = (candidate: SessionLogActor) => (round: TestRound, command: ScenarioCommand): string | undefined => round.command(command, candidate);
const participant = by(PARTICIPANT);

describe('a visit', () => {
  it('waits for the lead once it is due, and never comes by itself', () => {
    const round = new Drill();
    round.pass(12);
    round.release(1);
    expect(round.event('odile-tried-it')).toMatchObject({ status: 'pending', plannedMinute: 14, dueMinute: 14 });
    expect(round.play(5)).toEqual([]);
    expect(round.event('odile-tried-it').status).toBe('waiting');
    expect(round.state.here).toBeUndefined();
  });

  it('is not due before a release has run, and one that did not start is none', () => {
    const round = new Drill();
    round.pass(15);
    expect(round.event('odile-tried-it').status).toBe('pending');
    expect(round.event('odile-tried-it').dueMinute).toBeUndefined();
    expect(round.command({ type: 'let-in', eventId: 'odile-tried-it' })).toBe('Odile Marsh comes because of a release, and none has run yet.');
    round.release(1, false);
    expect(round.event('odile-tried-it').status).toBe('pending');
    round.pass(1).append({ kind: 'release.made', actor: PARTICIPANT, data: { version: 2, file: 'filter.ipynb', sha: 'b' } });
    expect(round.event('odile-tried-it').status).toBe('pending');
    round.append({ kind: 'release.ran', actor: SYSTEM, data: { version: 2, ok: true, result: RESULT } });
    expect(round.event('odile-tried-it')).toMatchObject({ status: 'waiting', dueMinute: 16, plannedMinute: 14 });
  });

  it('is put off from now, or from its own minute when that is still to come', () => {
    const round = new Drill();
    round.release(1).pass(4);
    round.command({ type: 'later', eventId: 'odile-tried-it', minutes: 2 });
    expect(round.event('odile-tried-it').dueMinute).toBe(16);
    round.pass(16);
    expect(round.event('odile-tried-it').status).toBe('waiting');
    round.command({ type: 'later', eventId: 'odile-tried-it', minutes: 5 });
    expect(round.event('odile-tried-it')).toMatchObject({ status: 'pending', dueMinute: 25, visit: { later: { minutes: 5 } } });
    expect(round.pass(5).event('odile-tried-it').status).toBe('waiting');
    expect(round.command({ type: 'later', eventId: 'odile-tried-it', minutes: 0 })).toMatch(/more than 0/);
  });

  it('keeps what was said, which points were made and when they left', () => {
    const round = Drill.withOdile();
    expect(round.state.here).toMatchObject({ castId: 'odile', why: 'visit', eventId: 'odile-tried-it', since: { minute: 14 } });
    round.say('odile', 'I ran it on this week\'s post.', ['ran', 'nonsense']).pass(1).say('odile', 'It lost a letter from Orla Finch.', ['lost', 'ran']);
    round.say('pavel', 'I am not even here.');
    const { visit, status } = round.event('odile-tried-it');
    expect(status).toBe('in');
    expect(visit).toMatchObject({ lines: 2, points: [{ id: 'ran', made: { minute: 14 } }, { id: 'lost', made: { minute: 15 } }] });
    expect(round.state.said.map(({ text, points, from }) => [text, points, from])).toEqual([
      ['I ran it on this week\'s post.', ['ran'], 'model'], ['It lost a letter from Orla Finch.', ['ran', 'lost'], 'model'],
    ]);
    round.command({ type: 'steer', eventId: 'odile-tried-it', words: ' press on the lost letter ' });
    expect(round.state.steers).toMatchObject([{ castId: 'odile', eventId: 'odile-tried-it', words: 'press on the lost letter' }]);
    round.command({ type: 'thank' });
    expect(round.state.here?.thanked).toBeDefined();
    expect(round.command({ type: 'thank' })).toMatch(/on the way out/);
    round.pass(1).go('odile');
    expect(round.state.here).toBeUndefined();
    expect(round.event('odile-tried-it')).toMatchObject({ status: 'left', settled: { minute: 14 }, visit: { left: { minute: 16 } } });
  });

  it('starts the wait of what comes after it when they have left', () => {
    const round = Drill.withOdile();
    expect(round.pass(6).event('pavel-deploys').status).toBe('pending');
    round.go('odile');
    expect(round.event('pavel-deploys')).toMatchObject({ plannedMinute: 40, dueMinute: 40 });
  });

  it('has the room to itself', () => {
    const round = Drill.withOdile();
    expect(round.command({ type: 'let-in', eventId: 'pavel-deploys' })).toBe('Odile Marsh is in the room. One at a time: thank them first.');
    expect(participant(round, { type: 'ask-in', castId: 'pavel' })).toMatch(/One at a time/);
    round.append({ kind: 'cast.joined', actor: SYSTEM, ref: 'pavel', data: { eventId: 'pavel-deploys' } });
    expect(round.state.here?.castId).toBe('odile');
    expect(round.event('pavel-deploys').status).toBe('pending');
    expect(round.command({ type: 'steer', eventId: 'pavel-deploys', words: 'x' })).toMatch(/not for "pavel-deploys"/);
    expect(round.command({ type: 'skip', eventId: 'odile-tried-it', reason: 'x' })).toMatch(/in the room/);
  });

  it('is let in, put off or skipped, and neither fired nor held', () => {
    const round = new Drill();
    expect(round.command({ type: 'fire', eventId: 'odile-tried-it' })).toMatch(/let-in/);
    expect(round.command({ type: 'hold', eventId: 'odile-tried-it' })).toMatch(/later/);
    expect(round.command({ type: 'let-in', eventId: 'close' })).toBe('"close" is not a visit.');
    round.append({ kind: 'scenario.event-fired', actor: SYSTEM, ref: 'odile-tried-it' });
    expect(round.event('odile-tried-it').status).toBe('pending');
    round.command({ type: 'skip', eventId: 'odile-tried-it', reason: 'no time' });
    expect(round.event('odile-tried-it').status).toBe('skipped');
    expect(round.event('pavel-deploys').dueMinute).toBe(20);
  });

  it('counts as faced once they were let in, and says which points nobody raised', () => {
    const round = Drill.withOdile();
    round.say('odile', 'It ran.', ['ran']).go('odile');
    expect(comparability(round.state)).toMatchObject({ comparable: false, faced: 1, notFaced: ['pavel-deploys'], notRaised: [{ eventId: 'odile-tried-it', points: ['lost'] }] });
  });

  it('ends with the round', () => {
    const round = Drill.withOdile();
    round.pass(1).command({ type: 'end' });
    expect(round.state.here).toBeUndefined();
    expect(round.event('odile-tried-it')).toMatchObject({ status: 'left', visit: { left: { minute: 15 } } });
  });
});

describe('the team', () => {
  it('is introduced once, one after the other', () => {
    const round = new Drill();
    expect(round.state.introductions).toEqual([{ castId: 'odile' }, { castId: 'pavel' }]);
    round.append({ kind: 'cast.joined', actor: SYSTEM, ref: 'odile', data: { introduction: true } });
    expect(round.state.here).toBeUndefined(); // Nobody asked for introductions yet.
    round.command({ type: 'introduce' });
    for (const castId of ['odile', 'pavel']) {
      round.append({ kind: 'cast.joined', actor: SYSTEM, ref: castId, data: { introduction: true } });
      expect(round.state.here).toMatchObject({ castId, why: 'introduction' });
      expect(round.command({ type: 'let-in', eventId: 'pavel-deploys' })).toBe('The team is still being introduced.');
      round.say(castId, 'Hello.', [], 'stored').go(castId);
    }
    expect(round.state.introductions.every(({ said }) => said)).toBe(true);
    expect(round.command({ type: 'introduce' })).toBe('The team has been introduced already.');
    expect(round.event('odile-tried-it').visit?.lines).toBe(0);
  });

  it('is asked in by the participant, who can do nothing else', () => {
    const round = new Drill();
    expect(participant(round, { type: 'ask-in', castId: 'pavel' })).toBeUndefined();
    expect(round.state.here).toMatchObject({ castId: 'pavel', why: 'asked' });
    expect(round.state.here?.eventId).toBeUndefined();
    expect(participant(round, { type: 'thank' })).toBe('Only the lead can do that.');
    expect(participant(round, { type: 'end' })).toBe('Only the lead can do that.');
    expect(round.command({ type: 'steer', words: 'be brief' })).toBeUndefined();
    expect(round.command({ type: 'thank' })).toBeUndefined();
    round.go('pavel');
    expect(round.event('pavel-deploys').status).toBe('pending');
  });
});

it('follows the round through its stages, and stays in one while its visitor is there', () => {
  const round = new Drill();
  expect(now(round.state)).toEqual(['meet']);
  expect(round.state.stages.map(({ visits }) => visits)).toEqual([[], [], ['odile-tried-it'], [], ['pavel-deploys']]);
  round.release(1).pass(18);
  expect(now(round.state)).toEqual(['testing']);
  round.command({ type: 'let-in', eventId: 'odile-tried-it' });
  expect(now(round.pass(3).state)).toEqual(['testing']);
  round.go('odile');
  expect(now(round.state)).toEqual(['second']);
  round.command({ type: 'let-in', eventId: 'pavel-deploys' });
  expect(now(round.state)).toEqual(['live']);
  round.go('pavel');
  expect(now(round.state)).toEqual(['live']);
});

describe('what the participant is sent', () => {
  it('holds who is here, what they said and the releases, and nothing of the visits', () => {
    const round = Drill.withOdile();
    round.say('odile', 'It lost a letter.', ['lost']);
    round.command({ type: 'steer', words: 'press them' });
    round.release(2, false);
    const view = participantView(round.pack, round.state);
    expect(view).toMatchObject({
      introduced: false, events: [],
      release: { file: 'filter.ipynb', provides: 'is_circular', says: expect.any(String) },
    });
    expect(view.release).not.toHaveProperty('check');
    expect(view.inRoom.map(({ castId }) => castId)).toEqual(['odile']);
    expect(view.said.map(({ text }) => text)).toEqual(['It lost a letter.']);
    expect(view.releases).toEqual([
      { version: 1, at: expect.any(Number), started: true },
      { version: 2, at: expect.any(Number), started: false, problem: '`is_circular` is not defined' },
    ]);
    const sent = JSON.stringify(view);
    const secrets = [
      ...round.pack.events.flatMap(({ visit }) => (visit ? [visit.title, visit.reason, visit.opens, visit.closes, ...visit.points.flatMap((point) => [point.id, point.point, point.stored])] : [])),
      ...round.pack.cast.map(({ intro }) => intro!), 'odile-tried-it', 'release/', 'marin', RESULT.headline, 'numbers', 'Orla Finch', 'press them', 'Second version',
    ];
    // "lost" is a point's id and a word she said.
    for (const secret of secrets.filter((text) => text !== 'lost' && text !== 'ran')) expect(sent).not.toContain(secret);
  });

  it('holds no release before the start', () => {
    expect(participantView(fixturePack('release-drill'), new TestRound(fixturePack('release-drill')).state)).not.toHaveProperty('release');
  });
});

describe('the pack', () => {
  const files = filesOf('release-drill');
  const edited = (file: string, change: (value: any) => void): Record<string, string> => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const value = JSON.parse(files[file]) as unknown;
    change(value);
    return { ...files, [file]: JSON.stringify(value) };
  };
  const problems = (changed: Record<string, string>): string[] => {
    const read = packFromFiles(changed);
    return read.ok ? [] : read.problems.map(({ path, message }) => `${path}: ${message}`);
  };

  it.each([
    ['an automatic visit', edited('events.json', (events) => { events[0].mode = 'auto'; }), /^events\.json \[0\]\.mode: .*make it "cue"/],
    ['a visit with nobody', edited('events.json', (events) => { delete events[0].who; }), /^events\.json \[0\]\.who: is missing/],
    ['a visit without its reason to come', edited('events.json', (events) => { delete events[0].visit; }), /^events\.json \[0\]\.visit: is missing/],
    ['one point', edited('events.json', (events) => { events[1].visit.points.pop(); }), /needs at least 2 entries/],
    ['five points', edited('events.json', (events) => { events[0].visit.points.push(...[1, 2, 3].map((n) => ({ id: `p${n}`, point: 'x', stored: 'x' }))); events[0].visit.maxLines = 8; }), /at most 4 entries, and this has 5/],
    ['a speech', edited('events.json', (events) => { events[0].visit.opens = 'long '.repeat(50); }), /visit\.opens: must be at most 200 characters, and this is 250/],
    ['too few lines', edited('events.json', (events) => { events[0].visit.maxLines = 2; }), /must be 3 or more/],
    ['a stage nobody knows', edited('events.json', (events) => { events[1].visit.stage = 'end'; }), /"end" is not a stage/],
    ['a visit with no minute and no stage', edited('events.json', (events) => { events[0].when = { on: 'release.ran' }; }), /no minute says which stage/],
    ['a visit on something else', edited('events.json', (events) => { events[2].visit = events[0].visit; }), /only for an event with "does": "visit"/],
    ['stages out of order', edited('stages.json', (stages) => { stages[2].at = 2; }), /^stages\.json \[2\]\.at: .*in the order they happen/],
    ['a check the participant is handed', edited('release.json', (release) => { release.check = 'assets/check.py'; }), /^release\.json check: .*outside its assets/],
    ['a release with no workspace', Object.fromEntries(Object.entries(files).filter(([name]) => name !== 'workspace.json')), /^release\.json: needs a workspace/],
    ['a visit for a release nobody can make', Object.fromEntries(Object.entries(files).filter(([name]) => name !== 'release.json')), /the pack has none to make/],
  ])('says what is wrong with %s', (_name, changed, message) => {
    expect(problems(changed)).toEqual([expect.stringMatching(message)]);
  });

  it('is read from its folder, with every stored line and every file in its hash', () => {
    const pack = fixturePack('release-drill');
    expect(validatePack(pack).ok).toBe(true);
    expect(castLines(pack).filter(({ castId }) => castId === 'odile').map(({ text }) => text)).toEqual([
      'I am Odile, I test what you make.', 'I ran your filter on this week\'s post.', 'It caught most of the circulars.',
      'It also threw away a real letter. What do you make of that?', 'Thank you, I will leave you to it.', 'About 500 letters a week.', 'I would have to look that up.',
    ]);
    expect(packFilePaths(pack)).toEqual(['assets/filter.ipynb', 'release/check.py', 'release/week.csv']);
    const hashes = Object.fromEntries(packFilePaths(pack).map((path) => [path, 'one']));
    expect(packHash(pack, { ...hashes, 'release/check.py': 'two' })).not.toBe(packHash(pack, hashes));
    expect(() => packHash(pack, { 'assets/filter.ipynb': 'one' })).toThrow('release/check.py');
  });
});

it('takes a result only when the check printed one', () => {
  expect(releaseResult(RESULT)).toEqual(RESULT);
  expect(releaseResult({ ...RESULT, numbers: { lost: 'two' } })).toBeUndefined();
  expect(releaseResult({ ...RESULT, examples: [{ id: 1 }] })).toBeUndefined();
  expect(releaseResult('ok')).toBeUndefined();
});
