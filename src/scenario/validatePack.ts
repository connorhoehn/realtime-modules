// Whether a pack may be played, and if not, everything that is wrong with it at
// once. People and models write packs by hand, so a message names the thing, says
// what is wrong with it, and lists what would have been right.
//
// The schema says what each field may hold. The checks below say what only the
// whole pack can: ids that exist, files that are where they should be, events
// that can happen. They skip the parts the schema has already refused, so one
// mistake gives one message.

import type {
  CastMember, PackAgentStep, PackAsset, PackCheck, PackDecision, PackEvent, PackFact, PackGroundworkStep, PackPoint, PackRubric, PackSeen, PackStage, PackWorkspace,
  ScenarioPack,
} from './ScenarioPack';
import { checkPattern } from './checks';
import { packMinute } from './packMinute';
import { SCENARIO_PACK_SCHEMA } from './packSchema';
import { checkSchema, isRecord, type SchemaProblem } from './schema';
import { isSessionLogKind, parseTrigger, SESSION_LOG_KINDS } from './sessionLog';

/** `path` is where in the pack (`events[2].when.at`); the message reads on from it. */
export type PackProblem = SchemaProblem;

export type PackValidation = { ok: true; pack: ScenarioPack } | { ok: false; problems: PackProblem[] };

export function validatePack(input: unknown): PackValidation {
  const problems = findProblems(input, (path) => path || 'pack');
  return problems.length > 0 ? { ok: false, problems } : { ok: true, pack: input as ScenarioPack };
}

/** Everything wrong with a pack. `show` writes a place the way the reader knows it, in the paths and inside the messages. */
export function findProblems(input: unknown, show: (path: string) => string): PackProblem[] {
  const problems = checkSchema(SCENARIO_PACK_SCHEMA, input);
  if (isRecord(input)) {
    const parts = new PackParts(input, problems.map((problem) => problem.path), show);
    for (const check of CHECKS) check(parts, (path, message) => { problems.push({ path, message }); });
  }
  return problems.map(({ path, message }) => ({ path: show(path), message }));
}

interface Placed<T> {
  item: T;
  path: string;
}

/** Reads a pack that may be broken: only the parts the schema passed come out as what they should be. */
class PackParts {
  constructor(
    private readonly pack: Record<string, unknown>,
    private readonly broken: string[],
    readonly show: (path: string) => string,
  ) {}

  get minutes(): number | undefined {
    return this.sound('minutes') ? (this.pack.minutes as number) : undefined;
  }

  /** How long the groundwork may last; 0 without one. */
  get groundwork(): number {
    return this.sound('groundwork') && isRecord(this.pack.groundwork) ? (this.pack.groundwork.atMost as number) : 0;
  }

  has(part: 'release' | 'workspace'): boolean {
    return this.pack[part] !== undefined;
  }

  get surfaces(): string[] | undefined {
    return Array.isArray(this.pack.surfaces) ? this.pack.surfaces.filter((name) => typeof name === 'string') : undefined;
  }

  /** The sound entries of a list, each with its place in the pack. */
  list<T>(path: string): Placed<T>[] {
    const raw = this.raw(path);
    if (!Array.isArray(raw)) return [];
    return raw.map((item, index) => ({ item: item as T, path: `${path}[${index}]` })).filter((placed) => this.sound(placed.path));
  }

  /** Every id in a list, also of entries with something else wrong. Undefined when there is no list to look in. */
  ids(path: string): string[] | undefined {
    const raw = this.raw(path);
    return Array.isArray(raw) ? raw.map((item) => (isRecord(item) ? item.id : undefined)).filter((id) => typeof id === 'string') : undefined;
  }

  private raw(path: string): unknown {
    return path.split('.').reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), this.pack);
  }

  private sound(path: string): boolean {
    return !this.broken.some((bad) => bad === path || bad.startsWith(`${path}.`) || bad.startsWith(`${path}[`));
  }
}

type Report = (path: string, message: string) => void;
type Check = (parts: PackParts, report: Report) => void;

const quoted = (words: readonly string[]): string => (words.length > 0 ? words.map((word) => `"${word}"`).join(', ') : 'none');

/** Reports `id` when it is not one of `known`, and says which ones are. */
function expectId(report: Report, path: string, id: string | undefined, known: readonly string[] | undefined, what: string): void {
  if (id === undefined || known === undefined || known.includes(id)) return;
  report(path, `"${id}" is not ${what}; the pack has ${quoted(known)}`);
}

function reportTwice(report: Report, placed: { value: string; path: string }[], message: (value: string, first: string) => string): void {
  const first = new Map<string, string>();
  for (const { value, path } of placed) {
    const earlier = first.get(value);
    if (earlier === undefined) first.set(value, path);
    else report(path, message(value, earlier));
  }
}

const LISTS_WITH_IDS = ['competencies', 'cast', 'assets', 'facts', 'events', 'stages', 'panelOnly.flaws', 'panelOnly.checks', 'panelOnly.decisions', 'groundwork.steps', 'workspace.runs'];

const idsAreUnique: Check = (parts, report) => {
  for (const path of LISTS_WITH_IDS) {
    const ids = parts.list<{ id: string }>(path).map(({ item, path: at }) => ({ value: item.id, path: `${at}.id` }));
    reportTwice(report, ids, (id, first) => `"${id}" is already the id at ${parts.show(first)}; every id is used once`);
  }
};

/** Words that stand where an event's id can stand, so no event may be called that. */
const RESERVED_EVENT_IDS: Record<string, string> = { start: 'in an asset\'s "from"', all: 'when the lead holds the round' };

const eventIdsAreFree: Check = (parts, report) => {
  for (const { item, path } of parts.list<PackEvent>('events')) {
    if (Object.hasOwn(RESERVED_EVENT_IDS, item.id)) {
      report(`${path}.id`, `"${item.id}" has a meaning of its own ${RESERVED_EVENT_IDS[item.id]}; choose another id`);
    }
  }
};

const castCanAnswer: Check = (parts, report) => {
  const holders = new Set(parts.list<PackFact>('facts').map(({ item }) => item.holder));
  for (const { item, path } of parts.list<CastMember>('cast')) {
    if (holders.has(item.id) && item.deflections.length === 0) {
      report(`${path}.deflections`, `is empty, and "${item.id}" holds facts, so they will be asked things they do not know; give at least one way to say so`);
    }
  }
};

const factsPointAtThePack: Check = (parts, report) => {
  for (const { item, path } of parts.list<PackFact>('facts')) {
    expectId(report, `${path}.holder`, item.holder, parts.ids('cast'), 'in the cast');
    expectId(report, `${path}.flaw`, item.flaw, parts.ids('panelOnly.flaws'), 'a planted flaw');
  }
};

const assetsPointAtThePack: Check = (parts, report) => {
  const events = parts.ids('events');
  for (const { item, path } of parts.list<PackAsset>('assets')) {
    if (item.from !== 'start') expectId(report, `${path}.from`, item.from, events, '"start" or an event');
    expectId(report, `${path}.opensIn`, item.opensIn, parts.surfaces, 'one of the pack\'s surfaces');
  }
};

const eventsPointAtThePack: Check = (parts, report) => {
  const assets = parts.list<PackAsset>('assets');
  for (const { item, path } of parts.list<PackEvent>('events')) {
    expectId(report, `${path}.who`, item.who, parts.ids('cast'), 'in the cast');
    expectId(report, `${path}.assetId`, item.assetId, parts.ids('assets'), 'an asset');
    if ('after' in item.when) expectId(report, `${path}.when.after`, item.when.after, parts.ids('events'), 'an event');
    if ('on' in item.when) checkTrigger(parts, report, `${path}.when.on`, item.when.on);
    // The asset's own `from` is what makes it appear, so a drop that disagrees would hand over nothing new.
    const dropped = item.does === 'drop' ? assets.find((asset) => asset.item.id === item.assetId) : undefined;
    if (dropped && dropped.item.from !== item.id) {
      report(`${dropped.path}.from`, `is "${dropped.item.from}", but the event "${item.id}" drops this file; make it "${item.id}"`);
    }
  }
};

function checkTrigger(parts: PackParts, report: Report, path: string, on: string): void {
  const { kind, ref } = parseTrigger(on);
  if (!isSessionLogKind(kind)) {
    report(path, `"${kind}" is not a kind of log entry; the kinds are ${Object.keys(SESSION_LOG_KINDS).join(', ')}`);
    return;
  }
  if (kind === 'scenario.ended') report(path, 'nothing happens after the round has ended, so this event never would');
  if (ref === undefined) return;
  const names = SESSION_LOG_KINDS[kind];
  if (names === 'nothing') report(path, `"${kind}" is not about one thing, so write it without ":${ref}"`);
  else if (names === 'agent-step') {
    const files = parts.list<PackAgentStep>('workspace.agent.steps').map(({ item }) => item.file);
    if (!files.includes(ref)) report(path, files.length ? `"${ref}" is not the file of a step; the steps are ${files.join(', ')}` : `"${ref}" is no step: this pack's agent does not work in steps`);
  } else if (names !== 'place') expectId(report, path, ref, parts.ids(TRIGGER_LISTS[names].path), TRIGGER_LISTS[names].what);
}

const TRIGGER_LISTS = {
  event: { path: 'events', what: 'an event' },
  fact: { path: 'facts', what: 'a fact' },
  cast: { path: 'cast', what: 'in the cast' },
  asset: { path: 'assets', what: 'an asset' },
  step: { path: 'groundwork.steps', what: 'a step of the groundwork' },
  decision: { path: 'panelOnly.decisions', what: 'a question about a decision' },
};

const eventsCanHappen: Check = (parts, report) => {
  const events = new Map(parts.list<PackEvent>('events').map((placed) => [placed.item.id, placed]));
  const arrivesWith = new Map(parts.list<PackAsset>('assets').map(({ item }) => [item.id, item.from]));
  const cleared = new Set<string>();
  for (const start of events.keys()) {
    const chain: string[] = [];
    let next: string | undefined = start;
    while (next !== undefined && events.has(next) && !cleared.has(next) && !chain.includes(next)) {
      chain.push(next);
      next = waitsFor(events.get(next)!.item, arrivesWith);
    }
    if (next !== undefined && chain.includes(next)) {
      const circle = chain.slice(chain.indexOf(next));
      const steps = circle.map((id, index) => `"${id}" waits for "${circle[(index + 1) % circle.length]}"`);
      report(`${events.get(next)!.path}.when`, `closes a circle: ${steps.join(' and ')}, so none of it can ever happen`);
    }
    chain.forEach((id) => cleared.add(id));
  }
};

/** The event that has to come first, when there is one: named outright, or bringing the file whose opening is waited for. */
function waitsFor({ when }: PackEvent, arrivesWith: Map<string, string>): string | undefined {
  if ('after' in when) return when.after;
  if ('at' in when) return undefined;
  const { kind, ref } = parseTrigger(when.on);
  if (kind === 'scenario.event-fired' || kind === 'scenario.event-skipped') return ref;
  return kind === 'asset.opened' && ref !== undefined ? arrivesWith.get(ref) : undefined;
}

const eventsFitTheRound: Check = (parts, report) => {
  const { minutes, groundwork } = parts;
  if (minutes === undefined) return;
  if (groundwork >= minutes) report('groundwork.atMost', `is minute ${groundwork}, and the round is ${minutes} minutes long`);
  const placed = parts.list<PackEvent>('events');
  const events = new Map(placed.map(({ item }) => [item.id, item]));
  const earliest = (event: PackEvent): number => groundwork + packMinute(event, events).minute;
  for (const { item, path } of placed) {
    const minute = earliest(item);
    if (minute <= minutes) continue;
    const before = 'after' in item.when ? events.get(item.when.after) : undefined;
    if (before && earliest(before) > minutes) continue; // The event it follows has the message already.
    report(`${path}.when`, `puts "${item.id}" at minute ${minute}${before ? ' at the earliest' : ''}${groundwork > 0 ? `, after ${groundwork} of groundwork` : ''}, and the round is ${minutes} minutes long`);
  }
};

const workspaceFilesHaveRoom: Check = (parts, report) => {
  const targets = parts.list<PackWorkspace['files'][number]>('workspace.files').map(({ item, path }) => ({ value: item.to, path: `${path}.to` }));
  reportTwice(report, targets, (to, first) => `"${to}" is already where ${parts.show(first)} puts a file`);
};

const agentAsksOneWay: Check = (parts, report) => {
  const steps = parts.list<PackAgentStep>('workspace.agent.steps');
  if (steps.length === 0) return;
  if (parts.list<string>('workspace.agent.gate').length > 0) report('workspace.agent.gate', 'is there beside workspace.agent.steps: an agent waits for files or works in steps, not both');
  reportTwice(report, steps.map(({ item, path }) => ({ value: item.file, path: `${path}.file` })), (file, first) => `"${file}" is already the file of ${parts.show(first)}`);
  const lists = steps.filter(({ item }) => item.tasks);
  for (const { path } of lists.slice(1)) report(`${path}.tasks`, `makes a second checklist, and ${parts.show(`${lists[0]!.path}.tasks`)} is one already`);
};

const rubricsMatchCompetencies: Check = (parts, report) => {
  const rubric = parts.list<PackRubric>('panelOnly.rubric');
  for (const { item, path } of rubric) {
    expectId(report, `${path}.competencyId`, item.competencyId, parts.ids('competencies'), 'a competency of this pack');
  }
  const judged = rubric.map(({ item, path }) => ({ value: item.competencyId, path: `${path}.competencyId` }));
  reportTwice(report, judged, (id, first) => `"${id}" is already judged at ${parts.show(first)}`);
};

const visitsCanHappen: Check = (parts, report) => {
  const placed = parts.list<PackEvent>('events');
  const events = new Map(placed.map(({ item }) => [item.id, item]));
  const stages = parts.ids('stages') ?? [];
  for (const { item, path } of placed) {
    if (item.does !== 'visit') {
      if (item.visit) report(`${path}.visit`, `is only for an event with "does": "visit", and "${item.id}" is a "${item.does}"`);
      continue;
    }
    if (item.mode !== 'cue') report(`${path}.mode`, `is "${item.mode}"; a visit waits for the lead to let them in, so make it "cue"`);
    for (const field of ['text', 'assetId'] as const) {
      if (item[field] !== undefined) report(`${path}.${field}`, 'is not said or handed over in a visit; what they say is in "visit"');
    }
    if (!item.visit) continue;
    const points = item.visit.points.map((point: PackPoint, index) => ({ value: point.id, path: `${path}.visit.points[${index}].id` }));
    reportTwice(report, points, (id, first) => `"${id}" is already the id at ${parts.show(first)}; every point of a visit has its own`);
    if (item.visit.maxLines < item.visit.points.length + 1) {
      report(`${path}.visit.maxLines`, `is ${item.visit.maxLines}, and ${item.visit.points.length} points need at least ${item.visit.points.length + 1} lines: one to come in with and one each`);
    }
    expectId(report, `${path}.visit.stage`, item.visit.stage, stages, 'a stage');
    if (stages.length > 0 && item.visit.stage === undefined && !packMinute(item, events).known) {
      report(`${path}.visit.stage`, `is missing: "${item.id}" waits for something the participant does, so no minute says which stage it belongs to; the stages are ${quoted(stages)}`);
    }
    if (item.visit.needs === 'release' && !parts.has('release')) report(`${path}.visit.needs`, 'waits for a release, and the pack has none to make');
  }
};

const stagesAreInOrder: Check = (parts, report) => {
  const { minutes } = parts;
  const stages = parts.list<PackStage>('stages');
  stages.forEach(({ item, path }, index) => {
    const before = stages[index - 1]?.item;
    if (before && item.at <= before.at) report(`${path}.at`, `is minute ${item.at}, and "${before.id}" before it begins at ${before.at}; stages are in the order they happen`);
    if (minutes !== undefined && item.at >= minutes) report(`${path}.at`, `is minute ${item.at}, and the round is ${minutes} minutes long`);
  });
};

const releaseHasAWorkspace: Check = (parts, report) => {
  if (parts.has('release') && !parts.has('workspace')) report('release', 'needs a workspace: it is a file of the workspace that is released');
};

const changesCanBeMade: Check = (parts, report) => {
  for (const { item, path } of parts.list<PackEvent>('events')) {
    if (item.does !== 'change') {
      if (item.run !== undefined) report(`${path}.run`, `is only for an event with "does": "change", and "${item.id}" is a "${item.does}"`);
      continue;
    }
    if (!parts.has('workspace')) report(`${path}.does`, 'changes something in the workspace, and the pack has none');
    if (item.who !== undefined && item.text === undefined) report(`${path}.text`, `is missing: "${item.who}" makes this change, so say what they tell the participant`);
  }
};

const whatIsWatchedCanBeSeen: Check = (parts, report) => {
  const files = parts.list<PackWorkspace['files'][number]>('workspace.files').map(({ item }) => item.to);
  const watched: { what?: PackSeen; path: string }[] = [
    ...parts.list<PackCheck>('panelOnly.checks').flatMap(({ item, path }) => [{ what: item.done, path: `${path}.done` }, { what: item.before, path: `${path}.before` }]),
    ...parts.list<PackDecision>('panelOnly.decisions').map(({ item, path }) => ({ what: item.when, path: `${path}.when` })),
    ...parts.list<PackGroundworkStep>('groundwork.steps').map(({ item, path }) => ({ what: item.done, path: `${path}.done` })),
  ];
  for (const { what, path } of watched) {
    for (const [key, value] of Object.entries((what ?? {}) as Record<string, string>)) {
      const at = `${path}.${key}`;
      if (key === 'asks') expectId(report, at, value, parts.ids('facts'), 'a fact');
      else if (key === 'accepts') {
        const steps = parts.list<PackAgentStep>('workspace.agent.steps').map(({ item }) => item.file);
        if (!steps.includes(value)) report(at, steps.length ? `"${value}" is not the file of a step; the steps are ${steps.join(', ')}` : `"${value}" is no step: this pack's agent does not work in steps`);
      }
      // A path may be of a file nobody has made yet, and a host names places of its own ("sheet:teams"). A plain word has to be an id.
      else if (key === 'opens' && !/[./:]/.test(value) && !files.includes(value)) expectId(report, at, value, parts.ids('assets'), 'an asset, or a path in the workspace');
      else if (key === 'run' || key === 'prints' || key === 'says') {
        const problem = patternProblem(value);
        if (problem) report(at, problem);
      }
    }
  }
};

const decisionsMatchCompetencies: Check = (parts, report) => {
  for (const { item, path } of parts.list<PackDecision>('panelOnly.decisions')) {
    expectId(report, `${path}.competencyId`, item.competencyId, parts.ids('competencies'), 'a competency of this pack');
  }
};

function patternProblem(source: string): string | undefined {
  try {
    return checkPattern(source).test('') ? `"${source}" matches everything, so it would show nothing` : undefined;
  } catch (error) {
    return `"${source}" is not a pattern: ${error instanceof Error ? error.message : String(error)}`;
  }
}

const CHECKS: Check[] = [
  idsAreUnique, eventIdsAreFree, castCanAnswer, factsPointAtThePack, assetsPointAtThePack, eventsPointAtThePack,
  eventsCanHappen, eventsFitTheRound, workspaceFilesHaveRoom, agentAsksOneWay, rubricsMatchCompetencies,
  visitsCanHappen, stagesAreInOrder, releaseHasAWorkspace, changesCanBeMade, whatIsWatchedCanBeSeen, decisionsMatchCompetencies,
];
