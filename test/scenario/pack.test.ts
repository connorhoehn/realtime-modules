// Packs are written by hand, by people and by models, so the messages are part
// of the contract: each case below breaks one thing and reads the whole answer.

import { createHash } from 'crypto';
import {
  packContentPaths, packFromFiles, packHash, SCENARIO_PACK_SCHEMA, validatePack, type JsonSchema, type PackProblem, type ScenarioPack,
} from '../../src/scenario';
import { filesOf, fixturePack } from './support';

function problemsOf(input: unknown): string[] {
  const result = validatePack(input);
  return result.ok ? [] : result.problems.map(({ path, message }) => `${path} ${message}`);
}

function broken(change: (pack: any) => void): string[] {
  const pack = structuredClone(fixturePack());
  change(pack);
  return problemsOf(pack);
}

describe('validatePack', () => {
  it('passes a pack that rehearses a meeting, with files, a cue, a trigger and a checkpoint', () => {
    const pack = fixturePack();
    expect(validatePack(pack)).toEqual({ ok: true, pack });
  });

  it.each<[string, (pack: any) => void, string[]]>([
    ['two events with one id', (pack) => { pack.events[3].id = 'open'; }, ['events[3].id "open" is already the id at events[0].id; every id is used once']],
    ['an unknown character', (pack) => { pack.events[0].who = 'inez'; }, ['events[0].who "inez" is not in the cast; the pack has "ines", "tom"']],
    ['a fact nobody holds', (pack) => { pack.facts[0].holder = 'ana'; }, ['facts[0].holder "ana" is not in the cast; the pack has "ines", "tom"']],
    ['an unknown flaw', (pack) => { pack.facts[0].flaw = 'dates'; }, ['facts[0].flaw "dates" is not a planted flaw; the pack has "date"']],
    ['an unknown event before', (pack) => { pack.events[3].when.after = 'budget'; },
      ['events[3].when.after "budget" is not an event; the pack has "open", "cost", "budget-lands", "react", "close"']],
    ['a surface the pack does not use', (pack) => { pack.assets[0].opensIn = 'sheet'; },
      ['assets[0].opensIn "sheet" is not one of the pack\'s surfaces; the pack has "deck", "notes"']],
    ['a rubric for a competency the pack lacks', (pack) => { pack.panelOnly.rubric[0].competencyId = 'charm'; },
      ['panelOnly.rubric[0].competencyId "charm" is not a competency of this pack; the pack has "clarity", "pushback"']],
    ['one competency judged twice', (pack) => { pack.panelOnly.rubric.push(pack.panelOnly.rubric[0]); },
      ['panelOnly.rubric[1].competencyId "pushback" is already judged at panelOnly.rubric[0].competencyId']],
    ['a character with no voice', (pack) => { delete pack.cast[1].voice; },
      ['cast[1].voice is missing: the voice their lines are spoken in, for example { "speaker": "Serena" } (in "tom")']],
    ['an empty voice', (pack) => { pack.cast[1].voice.speaker = ' '; }, ['cast[1].voice.speaker is empty (in "tom")']],
    ['a character who holds facts and cannot say no', (pack) => { pack.cast[0].deflections = []; },
      ['cast[0].deflections is empty, and "ines" holds facts, so they will be asked things they do not know; give at least one way to say so']],
    ['an event past the end', (pack) => { pack.events[4].when.at = 70; }, ['events[4].when puts "close" at minute 70, and the round is 30 minutes long']],
    ['a chain past the end', (pack) => { pack.events[3].when.minutes = 20; },
      ['events[3].when puts "react" at minute 32 at the earliest, and the round is 30 minutes long']],
    ['a circle', (pack) => { pack.events[2].when = { after: 'react', minutes: 1 }; },
      ['events[2].when closes a circle: "budget-lands" waits for "react" and "react" waits for "budget-lands", so none of it can ever happen']],
    ['an event that waits for itself', (pack) => { pack.events[4].when = { after: 'close', minutes: 1 }; },
      ['events[4].when closes a circle: "close" waits for "close", so none of it can ever happen']],
    ['an event that waits for the file it brings', (pack) => { pack.events[2].when = { on: 'asset.opened:budget' }; },
      ['events[2].when closes a circle: "budget-lands" waits for "budget-lands", so none of it can ever happen']],
    ['a kind of log entry that does not exist', (pack) => { pack.events[1].when.on = 'asset.open:deck'; }, [expect.stringContaining(
      'events[1].when.on "asset.open" is not a kind of log entry; the kinds are scenario.started,') as unknown as string]],
    ['a trigger on a file that does not exist', (pack) => { pack.events[1].when.on = 'asset.opened:slides'; },
      ['events[1].when.on "slides" is not an asset; the pack has "deck", "budget"']],
    ['a trigger on the end', (pack) => { pack.events[4].when = { on: 'scenario.ended' }; },
      ['events[4].when.on nothing happens after the round has ended, so this event never would']],
    ['an event named like a word of the format', (pack) => { pack.events[4].id = 'all'; },
      ['events[4].id "all" has a meaning of its own when the lead holds the round; choose another id']],
    ['a drop whose file was there all along', (pack) => { pack.assets[1].from = 'start'; },
      ['assets[1].from is "start", but the event "budget-lands" drops this file; make it "budget-lands"']],
    ['a line nobody says', (pack) => { delete pack.events[0].who; },
      ['events[0].who is missing, and "does": "say" needs it: the id of the character who does it (in "open")']],
    ['a field with a slip in its name', (pack) => { pack.cast[1].portrait_url = 'x'; },
      ['cast[1].portrait_url is not a field here; the fields are id, name, role, side, portrait, voice, intro, deflections (in "tom")']],
    ['a word that is not a choice', (pack) => { pack.events[4].mode = 'manual'; },
      ['events[4].mode "manual" is not one of "auto" (the clock), "cue" (the lead, once it is due) (in "close")']],
    ['a version that is a number', (pack) => { pack.version = 1; }, ['version must be text in quotes, and this is a number']],
    ['no length', (pack) => { pack.minutes = 0; }, ['minutes must be more than 0, and this is 0']],
    ['a time before the start', (pack) => { pack.events[4].when.at = -3; }, ['events[4].when.at must be 0 or more, and this is -3 (in "close")']],
    ['two times at once', (pack) => { pack.events[4].when = { at: 3, on: 'edit' }; }, [expect.stringContaining('events[4].when must be one of { "at": 14 }') as unknown as string]],
    ['a surface listed twice', (pack) => { pack.surfaces.push('deck'); }, ['surfaces[2] "deck" is in the list twice']],
    ['a fact with no topics', (pack) => { pack.facts[0].topics = []; }, ['facts[0].topics needs at least one entry: words that lead to this fact (in "freeze")']],
  ])('says what is wrong with %s', (_name, change, expected) => {
    expect(broken(change)).toEqual(expected);
  });

  it.each([
    '../secrets.csv', 'assets/../../secrets.csv', '/etc/hosts', 'assets//x.csv', './x.csv', 'assets/', 'assets\\..\\x.csv', 'C:/x.csv',
    'https://example.com/x.csv', 'assets/..', 'assets/x\n.csv',
  ])('refuses the path %j', (path) => {
    expect(broken((pack) => { pack.assets[0].path = path; })).toEqual([expect.stringContaining('is not a file in the pack\'s assets folder, written like "assets/teams.csv"')]);
  });

  it.each(['assets/a b.csv', 'assets/..data/x.csv', 'assets/project/.claude/skills/clean.md', 'assets/Größen.csv'])('takes the path %j', (path) => {
    expect(broken((pack) => { pack.assets[0].path = path; })).toEqual([]);
  });

  it.each(['flaws.json', 'exemplar/strong.json', 'voices/ines-1.wav', 'Assets/x.csv', 'assets'])('refuses to hand the participant %s', (path) => {
    const refused = [expect.stringContaining(`"${path}" is not a file in the pack's assets folder`)];
    expect(broken((pack) => { pack.assets[0].path = path; })).toEqual(refused);
    expect(broken((pack) => { pack.workspace = { image: 'x', files: [{ path, to: 'x' }] }; })).toEqual(refused);
  });

  it('checks the steps an agent works in before code: one to seven files, one way of asking, one checklist', () => {
    const steps = [{ file: 'spec/intent.md', title: 'Intent', by: 'person' }, { file: 'spec/plan.md', title: 'Plan' }, { file: 'spec/tasks.md', title: 'Tasks', tasks: true }];
    const withAgent = (agent: Record<string, unknown>) => broken((pack) => { pack.workspace = { image: 'project', files: [], agent: { model: 'small', ...agent } }; });
    expect(withAgent({ steps })).toEqual([]);
    expect(withAgent({ steps: steps.slice(0, 1) })).toEqual([]); // a plan alone, the person's, accepted before the agent starts
    expect(withAgent({ steps: [] })).toEqual([expect.stringContaining('workspace.agent.steps')]);
    expect(withAgent({ steps: Array.from({ length: 8 }, (_, i) => ({ file: `s${i}.md`, title: `Step ${i}` })) })).toEqual([expect.stringContaining('workspace.agent.steps')]);
    expect(withAgent({ steps: [{ file: '../intent.md', title: 'Intent', by: 'agent' }, { file: 'plan.md' }] })).toEqual([
      expect.stringContaining('workspace.agent.steps[0].file "../intent.md" is not a path inside the workspace'),
      expect.stringContaining('workspace.agent.steps[0].by'),
      expect.stringContaining('workspace.agent.steps[1].title is missing'),
    ]);
    expect(withAgent({ gate: ['intent.md'], steps: [...steps, { file: 'spec/plan.md', title: 'Plan again', tasks: true }] })).toEqual([
      'workspace.agent.gate is there beside workspace.agent.steps: an agent waits for files or works in steps, not both',
      'workspace.agent.steps[3].file "spec/plan.md" is already the file of workspace.agent.steps[1].file',
      'workspace.agent.steps[3].tasks makes a second checklist, and workspace.agent.steps[2].tasks is one already',
    ]);
    // An event may wait for one of them to be accepted, and for no other file.
    const waiting = (on: string, agent: Record<string, unknown>) => broken((pack) => { pack.workspace = { image: 'project', files: [], agent: { model: 'small', ...agent } }; pack.events[1]!.when = { on }; });
    expect(waiting('agent.step:spec/plan.md', { steps })).toEqual([]);
    expect(waiting('agent.step', { steps })).toEqual([]);
    expect(waiting('agent.step:README.md', { steps })).toEqual(['events[1].when.on "README.md" is not the file of a step; the steps are spec/intent.md, spec/plan.md, spec/tasks.md']);
    const watching = (accepts: string, agent: Record<string, unknown>) => broken((pack) => { pack.workspace = { image: 'project', files: [], agent: { model: 'small', ...agent } }; (pack.panelOnly as { checks?: unknown }).checks = [{ id: 'one', text: 'Accepts it', done: { accepts } }]; });
    expect(watching('spec/plan.md', { steps })).toEqual([]);
    expect(watching('notes.md', { steps })).toEqual(['panelOnly.checks[0].done.accepts "notes.md" is not the file of a step; the steps are spec/intent.md, spec/plan.md, spec/tasks.md']);
    expect(waiting('agent.step:plan.md', { gate: ['plan.md'] })).toEqual(['events[1].when.on "plan.md" is no step: this pack\'s agent does not work in steps']);
  });

  it('checks a workspace: where files go, and the files the agent waits for', () => {
    expect(broken((pack) => { pack.workspace = { image: 'notebook', files: [{ path: 'assets/a.csv', to: 'a.csv' }], agent: { model: 'small', gate: ['intent.md'] }, app: { port: 5173 } }; })).toEqual([]);
    expect(broken((pack) => { pack.workspace = { image: 'notebook', files: [], app: { port: 80 } }; })).toEqual(['workspace.app.port must be 1024 or more, and this is 80']);
    expect(broken((pack) => { pack.workspace = { image: 'debug', files: [], start: './shop start', opens: 'terminal' }; })).toEqual([]);
    expect(broken((pack) => { pack.workspace = { image: 'debug', files: [], start: '', opens: 'browser' }; })).toEqual([
      expect.stringContaining('workspace.start'), expect.stringContaining('workspace.opens'),
    ]);
    expect(broken((pack) => {
      pack.workspace = { image: 'notebook', files: [{ path: 'assets/a.csv', to: 'a.csv' }, { path: 'assets/b.csv', to: 'a.csv' }], agent: { gate: ['../intent.md'] } };
    })).toEqual([
      'workspace.agent.model is missing: the model behind it, by a name the host knows',
      expect.stringContaining('workspace.agent.gate[0] "../intent.md" is not a path inside the workspace'),
      // The files are sound, so what is wrong between them is said in the same answer.
      'workspace.files[1].to "a.csv" is already where workspace.files[0].to puts a file',
    ]);
  });

  it('checks what the pack says about the assistant, and needs nothing said', () => {
    expect(fixturePack().assistant).toBeUndefined();
    expect(broken((pack) => { pack.assistant = { participantMayAsk: true }; })).toEqual([]);
    expect(broken((pack) => { pack.assistant = { participantMayAsk: false }; })).toEqual([]);
    expect(broken((pack) => { pack.assistant = {}; })).toEqual([
      'assistant.participantMayAsk is missing: whether the participant may ask it for small pieces of work; without this only the panel may',
    ]);
    expect(broken((pack) => { pack.assistant = { participantMayAsk: 'yes', name: 'Ada' }; })).toEqual([
      'assistant.participantMayAsk must be true or false, and this is text in quotes',
      'assistant.name is not a field here; the fields are participantMayAsk',
    ]);
  });

  it('gives every problem at once, those the schema finds first', () => {
    expect(broken((pack) => {
      delete pack.title;
      pack.events[0].does = 'shout';
      pack.events[3].when.after = 'nowhere';
      pack.cast[0].id = 'Inês Duarte';
    })).toEqual([
      'title is missing: its name',
      expect.stringContaining('cast[0].id "Inês Duarte" is not an id'),
      expect.stringContaining('events[0].does "shout" is not one of'),
      'facts[0].holder "ines" is not in the cast; the pack has "Inês Duarte", "tom"',
      'events[1].who "ines" is not in the cast; the pack has "Inês Duarte", "tom"',
      'events[3].who "ines" is not in the cast; the pack has "Inês Duarte", "tom"',
      expect.stringContaining('events[3].when.after "nowhere" is not an event'),
    ]);
  });

  it.each([[null], ['pack'], [[]], [undefined], [42]])('answers for %j', (input) => {
    expect(problemsOf(input)).toEqual([expect.stringMatching(/^pack must be an object, and this is /)]);
  });

  it('is not fooled by names every object has', () => {
    expect(broken((pack) => { pack.constructor = {}; })).toEqual([expect.stringContaining('constructor is not a field here')]);
    expect(broken((pack) => { pack.events[1].when.on = 'toString'; })).toEqual([expect.stringContaining('"toString" is not a kind of log entry')]);
  });
});

describe('the JSON Schema', () => {
  const nodes = (schema: JsonSchema): JsonSchema[] => [
    schema, ...[...Object.values(schema.properties ?? {}), ...(schema.items ? [schema.items] : []), ...(schema.anyOf ?? [])].flatMap(nodes),
  ];

  it('explains every field, and lets no field in unannounced', () => {
    for (const node of nodes(SCENARIO_PACK_SCHEMA)) {
      expect(node.description).toBeTruthy();
      if (node.type === 'object') expect(node.additionalProperties).toBe(false);
      if (node.pattern) expect(() => new RegExp(node.pattern!, 'u')).not.toThrow();
    }
  });

  it('is plain JSON, so it can be written to a file', () => {
    expect(JSON.parse(JSON.stringify(SCENARIO_PACK_SCHEMA))).toEqual(SCENARIO_PACK_SCHEMA);
  });
});

describe('packFromFiles', () => {
  const from = (change: (files: Record<string, string>) => void): PackProblem[] => {
    const files = filesOf('steering-rehearsal');
    change(files);
    const result = packFromFiles(files);
    return result.ok ? [] : result.problems;
  };

  it('puts the folder together and passes over what is not part of the pack', () => {
    const files = { ...filesOf('steering-rehearsal'), 'exemplar/strong.json': 'not even JSON', 'assets/budget-v2.csv': 'a,b' };
    const result = packFromFiles(files);
    expect(result).toMatchObject({ ok: true, pack: { id: 'steering-rehearsal', panelOnly: { flaws: [{ id: 'date' }], rubric: [{ competencyId: 'pushback' }] } } });
    expect(result.ok && 'workspace' in result.pack).toBe(false);
  });

  it('names the file in every path, and inside the message', () => {
    const edit = (name: string, change: (value: any) => void) => (files: Record<string, string>): void => {
      const value = JSON.parse(files[name]);
      change(value);
      files[name] = JSON.stringify(value);
    };
    expect(from(edit('events.json', (events) => { events[3].id = 'open'; }))).toEqual([
      { path: 'events.json [3].id', message: '"open" is already the id at events.json [0].id; every id is used once' },
    ]);
    expect(from(edit('rubric.json', (rubric) => { delete rubric[0].anchors['4']; }))).toEqual([
      { path: 'rubric.json [0].anchors.4', message: 'is missing: what a 4 looks like' },
    ]);
    expect(from(edit('pack.json', (pack) => { delete pack.minutes; }))).toEqual([
      { path: 'pack.json minutes', message: 'is missing: how many minutes the round is planned to last' },
    ]);
  });

  it('says once that a file is missing or broken, and still checks the others', () => {
    expect(from((files) => {
      delete files['cast.json'];
      delete files['brief.md'];
      files['facts.json'] = '[{';
      files['flaws.json'] = '{}';
    })).toEqual([
      { path: 'brief.md', message: 'is missing from the pack\'s folder' },
      { path: 'cast.json', message: 'is missing from the pack\'s folder' },
      { path: 'facts.json', message: expect.stringMatching(/^is not valid JSON: /) },
      { path: 'flaws.json', message: 'must be a list, and this is an object' },
    ]);
    expect(from((files) => { delete files['pack.json']; }).map(({ path }) => path)).toEqual(['pack.json']);
    expect(from((files) => { files['brief.md'] = '\n'; })).toEqual([{ path: 'brief.md', message: 'is empty' }]);
  });

  it('sends a part written into pack.json to its own file', () => {
    expect(from((files) => { files['pack.json'] = files['pack.json'].replace('"minutes"', '"cast": [], "minutes"'); })).toEqual([
      { path: 'pack.json cast', message: 'belongs in cast.json' },
    ]);
  });

  it('reads a folder saved on Windows as the same pack', () => {
    const files = filesOf('steering-rehearsal');
    const windows = Object.fromEntries(Object.entries(files).map(([name, content]) => [name, `\uFEFF${content.replace(/\n/g, '\r\n')}`]));
    expect(packFromFiles(windows)).toEqual(packFromFiles(files));
  });
});

describe('packHash', () => {
  const reversed = <T>(value: T): T => {
    if (Array.isArray(value)) return value.map(reversed) as T;
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).reverse().map(([key, inner]) => [key, reversed(inner)])) as T;
  };

  it('does not depend on the order of the fields', () => {
    const pack = fixturePack();
    expect(JSON.stringify(reversed(pack))).not.toBe(JSON.stringify(pack));
    expect(packHash(reversed(pack))).toBe(packHash(pack));
  });

  it('is the SHA-256 of the pack with its keys in order, and stays what it was', () => {
    const tiny = { b: 'é', a: [1, { d: null, c: true }] } as unknown as ScenarioPack;
    expect(packHash({ ...tiny, assets: [] } as ScenarioPack))
      .toBe(createHash('sha256').update('{"pack":{"a":[1,{"c":true,"d":null}],"assets":[],"b":"é"}}').digest('hex'));
  });

  it('changes with any change, and with the order of a list', () => {
    const pack = fixturePack();
    const edited = structuredClone(pack);
    edited.events[0].text += '!';
    const reordered = { ...pack, events: [...pack.events].reverse() };
    expect(new Set([pack, edited, reordered].map((one) => packHash(one))).size).toBe(3);
  });

  it('covers the files a pack names when it is given their hashes', () => {
    const pack = fixturePack();
    pack.workspace = { image: 'x', files: [{ path: 'assets/start.py', to: 'start.py' }] };
    expect(packContentPaths(pack)).toEqual(['assets/budget-v2.csv', 'assets/start.py', 'assets/steering.pptx']);
    const hashes = { 'assets/steering.pptx': 'a', 'assets/budget-v2.csv': 'b', 'assets/start.py': 'c' };
    const pinned = packHash(pack, hashes);
    expect(packHash(pack, { ...hashes, 'voices/ines-1.wav': 'd' })).toBe(pinned);
    expect(packHash(pack, { ...hashes, 'assets/budget-v2.csv': 'changed' })).not.toBe(pinned);
    expect(packHash(pack)).not.toBe(pinned);
    expect(() => packHash(pack, { 'assets/steering.pptx': 'a' })).toThrow('no content hash was given for "assets/budget-v2.csv"');
  });
});
