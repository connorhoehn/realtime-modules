// The list a panel watches fill in: what counts, what does not, and which of
// two things came first.

import { checkStandings, packFromFiles, validatePack, type PackCheck, type ScenarioPack, type SessionLogDraft } from '../../src/scenario';
import { filesOf, fixturePack, LEAD, PARTICIPANT, SYSTEM } from './support';

const AGENT = { kind: 'agent', id: 'coder' } as const;

function packWith(checks: PackCheck[]): ScenarioPack {
  const pack = structuredClone(fixturePack());
  pack.assets.push({ id: 'log', title: 'The log', path: 'assets/monday.log', opensIn: 'files', from: 'start' } as unknown as ScenarioPack['assets'][number]);
  pack.workspace = { image: 'box', files: [{ path: 'assets/monday.log', to: 'monday.log' }] };
  return { ...pack, panelOnly: { ...pack.panelOnly, checks } };
}

const command = (words: string, output = '', actor: SessionLogDraft['actor'] = PARTICIPANT): SessionLogDraft => ({ actor, kind: 'run', data: { what: 'command', command: words, output, status: 'ok' } });
const states = (done: PackCheck['done'], entries: SessionLogDraft[], before?: PackCheck['before']) => (
  checkStandings(packWith([{ id: 'one', text: 'One thing', done, ...(before ? { before } : {}) }]), entries)[0]
);

describe('checkStandings', () => {
  it('has nothing to say of a pack without checks', () => {
    expect(checkStandings(fixturePack(), [command('ls')])).toEqual([]);
  });

  it('is open, then done at the first entry that shows it', () => {
    const [ls, first, again] = [command('ls'), command('gcore 41', 'Saved corefile core.41'), command('gcore 41', 'Saved corefile core.41')];
    expect(states({ run: '\\bgcore\\b' }, [ls])).toEqual({ id: 'one', text: 'One thing', state: 'open' });
    expect(states({ run: '\\bgcore\\b' }, [ls, first, again])?.by).toBe(first);
  });

  it('holds the output against its pattern too, line by line', () => {
    const passed = { run: 'cargo test', prints: '^test result: ok' };
    expect(states(passed, [command('cargo test', 'running 4 tests\ntest result: FAILED')])?.state).toBe('open');
    expect(states(passed, [command('cargo test --release', 'running 4 tests\ntest result: ok. 4 passed')])?.state).toBe('done');
  });

  it('is missed when what it must come before came first, and stays so', () => {
    const [kept, restarted] = [command('gcore 41'), command('systemctl restart api')];
    const before = { run: 'restart' };
    expect(states({ run: 'gcore' }, [restarted, kept], before)).toMatchObject({ state: 'missed', by: restarted });
    expect(states({ run: 'gcore' }, [kept, restarted], before)?.state).toBe('done');
    // One line that does both, in the order it is written.
    expect(states({ run: 'gcore' }, [command('gcore 41 && systemctl restart api')], before)?.state).toBe('done');
  });

  it('is missed when the round ends without it, and what comes later is too late', () => {
    const end: SessionLogDraft = { actor: LEAD, kind: 'scenario.ended' };
    expect(states({ run: 'gcore' }, [end, command('gcore 41')])).toEqual({ id: 'one', text: 'One thing', state: 'missed' });
  });

  it.each<[string, PackCheck['done'], SessionLogDraft, boolean]>([
    ['a command of the agent', { run: 'cargo bench' }, { actor: AGENT, kind: 'agent.action', data: { tool: 'run_command', command: 'cargo bench' } }, true],
    ['a command of the panel', { run: 'cargo bench' }, command('cargo bench', '', LEAD), false],
    ['a cell of a notebook', { run: 'groupby' }, { actor: PARTICIPANT, kind: 'run', data: { what: 'cell', code: 'df.groupby("team")' } }, true],
    ['an edit', { edits: 'src/route.rs' }, { actor: PARTICIPANT, kind: 'edit', ref: 'src/route.rs' }, true],
    ['an edit of another file', { edits: 'src/route.rs' }, { actor: PARTICIPANT, kind: 'edit', ref: 'src/route.rs.bak' }, false],
    ['an edit in a folder', { edits: 'src/' }, { actor: PARTICIPANT, kind: 'edit', ref: 'src/route.rs' }, true],
    ['an edit of the agent', { edits: 'src/route.rs' }, { actor: AGENT, kind: 'agent.action', ref: 'src/route.rs', data: { stage: 'write', ok: true } }, true],
    ['a file the agent only read', { edits: 'src/route.rs' }, { actor: AGENT, kind: 'agent.action', ref: 'src/route.rs', data: { stage: 'read', ok: true } }, false],
    ['a change the agent was refused', { edits: 'src/route.rs' }, { actor: AGENT, kind: 'agent.action', ref: 'src/route.rs', data: { stage: 'write', ok: false } }, false],
    ['a fact the lead had said', { asks: 'cost' }, { actor: LEAD, kind: 'scenario.fact-answered', ref: 'cost' }, true],
    ['a fact a teammate said in their own words', { asks: 'cost' }, { actor: SYSTEM, kind: 'cast.said', ref: 'tom', data: { text: 'About ten.', fact: 'cost' } }, true],
    ['a teammate who said something else', { asks: 'cost' }, { actor: SYSTEM, kind: 'cast.said', ref: 'tom', data: { text: 'Hello.' } }, false],
    ['an asset by its id', { opens: 'log' }, { actor: PARTICIPANT, kind: 'asset.opened', ref: 'log' }, true],
    ['an asset where it lies in the workspace', { opens: 'log' }, { actor: PARTICIPANT, kind: 'focus', ref: 'monday.log' }, true],
    ['a file by its path', { opens: 'notes.md' }, { actor: PARTICIPANT, kind: 'focus', ref: 'notes.md' }, true],
    ['a line of the participant', { says: 'how do you know' }, { actor: PARTICIPANT, kind: 'said', data: { text: 'And how do you know that?' } }, true],
    ['a line of the panel', { says: 'how do you know' }, { actor: LEAD, kind: 'said', data: { text: 'How do you know?' } }, false],
    ['a step that was accepted', { accepts: 'spec/intent.md' }, { actor: PARTICIPANT, kind: 'agent.step', ref: 'spec/intent.md', data: { action: 'accepted' } }, true],
    ['a step the panel accepted', { accepts: 'spec/intent.md' }, { actor: LEAD, kind: 'agent.step', ref: 'spec/intent.md', data: { action: 'accepted' } }, true],
    ['a step that was opened again', { accepts: 'spec/intent.md' }, { actor: PARTICIPANT, kind: 'agent.step', ref: 'spec/intent.md', data: { action: 'reopened' } }, false],
    ['another step', { accepts: 'spec/intent.md' }, { actor: PARTICIPANT, kind: 'agent.step', ref: 'spec/plan.md', data: { action: 'accepted' } }, false],
  ])('%s', (_name, done, entry, counts) => {
    expect(states(done, [entry])?.state).toBe(counts ? 'done' : 'open');
  });
});

describe('checks.json', () => {
  const problemsWith = (checks: unknown) => {
    const pack = structuredClone(fixturePack()) as unknown as { panelOnly: { checks: unknown } };
    pack.panelOnly.checks = checks;
    const result = validatePack(pack);
    return result.ok ? [] : result.problems.map(({ path, message }) => `${path} ${message}`);
  };
  const one = (done: unknown, rest = {}) => [{ id: 'one', text: 'One thing', done, ...rest }];

  it('is read from its own file, and a pack without one is what it was', () => {
    const files = filesOf('steering-rehearsal');
    const without = packFromFiles(files);
    expect(without.ok && 'checks' in without.pack.panelOnly).toBe(false);
    const checks = one({ run: 'cargo test', prints: 'ok' });
    expect(packFromFiles({ ...files, 'checks.json': JSON.stringify(checks) })).toMatchObject({ ok: true, pack: { panelOnly: { checks } } });
  });

  it.each<[string, unknown, string]>([
    ['a pattern that does not compile', one({ run: 'cargo (test' }), 'checks[0].done.run "cargo (test" is not a pattern: '],
    ['a pattern of the output', one({ run: 'cargo', prints: '[' }), 'checks[0].done.prints "[" is not a pattern: '],
    ['a pattern in "before"', one({ run: 'gcore' }, { before: { says: '+' } }), 'checks[0].before.says "+" is not a pattern: '],
    ['a pattern everything matches', one({ run: 'x*' }), 'checks[0].done.run "x*" matches everything, so it would show nothing'],
    ['a fact that does not exist', one({ asks: 'price' }), 'checks[0].done.asks "price" is not a fact; the pack has '],
    ['an asset that does not exist', one({ opens: 'slides' }), 'checks[0].done.opens "slides" is not an asset, or a path in the workspace; the pack has '],
    ['two with one id', [...one({ run: 'a' }), ...one({ run: 'b' })], 'checks[1].id "one" is already the id at panelOnly.checks[0].id'],
    ['something nobody can see', one({ thinks: 'hard' }), 'checks[0].done '],
  ])('refuses %s', (_name, checks, message) => {
    expect(problemsWith(checks)).toEqual([expect.stringContaining(`panelOnly.${message}`)]);
  });

  it('takes a path nobody has made yet, and a place only the host knows', () => {
    expect(problemsWith(one({ edits: 'plan.md' }, { before: { opens: 'src/line.rs' } }))).toEqual([]);
    expect(problemsWith(one({ opens: 'workspace:app' }))).toEqual([]);
  });
});
