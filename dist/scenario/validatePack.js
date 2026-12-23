"use strict";
// Whether a pack may be played, and if not, everything that is wrong with it at
// once. People and models write packs by hand, so a message names the thing, says
// what is wrong with it, and lists what would have been right.
//
// The schema says what each field may hold. The checks below say what only the
// whole pack can: ids that exist, files that are where they should be, events
// that can happen. They skip the parts the schema has already refused, so one
// mistake gives one message.
Object.defineProperty(exports, "__esModule", { value: true });
exports.validatePack = validatePack;
exports.findProblems = findProblems;
const checks_1 = require("./checks");
const packMinute_1 = require("./packMinute");
const packSchema_1 = require("./packSchema");
const schema_1 = require("./schema");
const sessionLog_1 = require("./sessionLog");
function validatePack(input) {
    const problems = findProblems(input, (path) => path || 'pack');
    return problems.length > 0 ? { ok: false, problems } : { ok: true, pack: input };
}
/** Everything wrong with a pack. `show` writes a place the way the reader knows it, in the paths and inside the messages. */
function findProblems(input, show) {
    const problems = (0, schema_1.checkSchema)(packSchema_1.SCENARIO_PACK_SCHEMA, input);
    if ((0, schema_1.isRecord)(input)) {
        const parts = new PackParts(input, problems.map((problem) => problem.path), show);
        for (const check of CHECKS)
            check(parts, (path, message) => { problems.push({ path, message }); });
    }
    return problems.map(({ path, message }) => ({ path: show(path), message }));
}
/** Reads a pack that may be broken: only the parts the schema passed come out as what they should be. */
class PackParts {
    pack;
    broken;
    show;
    constructor(pack, broken, show) {
        this.pack = pack;
        this.broken = broken;
        this.show = show;
    }
    get minutes() {
        return this.sound('minutes') ? this.pack.minutes : undefined;
    }
    /** How long the groundwork may last; 0 without one. */
    get groundwork() {
        return this.sound('groundwork') && (0, schema_1.isRecord)(this.pack.groundwork) ? this.pack.groundwork.atMost : 0;
    }
    has(part) {
        return this.pack[part] !== undefined;
    }
    get surfaces() {
        return Array.isArray(this.pack.surfaces) ? this.pack.surfaces.filter((name) => typeof name === 'string') : undefined;
    }
    /** The sound entries of a list, each with its place in the pack. */
    list(path) {
        const raw = this.raw(path);
        if (!Array.isArray(raw))
            return [];
        return raw.map((item, index) => ({ item: item, path: `${path}[${index}]` })).filter((placed) => this.sound(placed.path));
    }
    /** Every id in a list, also of entries with something else wrong. Undefined when there is no list to look in. */
    ids(path) {
        const raw = this.raw(path);
        return Array.isArray(raw) ? raw.map((item) => ((0, schema_1.isRecord)(item) ? item.id : undefined)).filter((id) => typeof id === 'string') : undefined;
    }
    raw(path) {
        return path.split('.').reduce((value, key) => ((0, schema_1.isRecord)(value) ? value[key] : undefined), this.pack);
    }
    sound(path) {
        return !this.broken.some((bad) => bad === path || bad.startsWith(`${path}.`) || bad.startsWith(`${path}[`));
    }
}
const quoted = (words) => (words.length > 0 ? words.map((word) => `"${word}"`).join(', ') : 'none');
/** Reports `id` when it is not one of `known`, and says which ones are. */
function expectId(report, path, id, known, what) {
    if (id === undefined || known === undefined || known.includes(id))
        return;
    report(path, `"${id}" is not ${what}; the pack has ${quoted(known)}`);
}
function reportTwice(report, placed, message) {
    const first = new Map();
    for (const { value, path } of placed) {
        const earlier = first.get(value);
        if (earlier === undefined)
            first.set(value, path);
        else
            report(path, message(value, earlier));
    }
}
const LISTS_WITH_IDS = ['competencies', 'cast', 'assets', 'facts', 'events', 'stages', 'panelOnly.flaws', 'panelOnly.checks', 'panelOnly.decisions', 'groundwork.steps', 'workspace.runs'];
const idsAreUnique = (parts, report) => {
    for (const path of LISTS_WITH_IDS) {
        const ids = parts.list(path).map(({ item, path: at }) => ({ value: item.id, path: `${at}.id` }));
        reportTwice(report, ids, (id, first) => `"${id}" is already the id at ${parts.show(first)}; every id is used once`);
    }
};
/** Words that stand where an event's id can stand, so no event may be called that. */
const RESERVED_EVENT_IDS = { start: 'in an asset\'s "from"', all: 'when the lead holds the round' };
const eventIdsAreFree = (parts, report) => {
    for (const { item, path } of parts.list('events')) {
        if (Object.hasOwn(RESERVED_EVENT_IDS, item.id)) {
            report(`${path}.id`, `"${item.id}" has a meaning of its own ${RESERVED_EVENT_IDS[item.id]}; choose another id`);
        }
    }
};
const castCanAnswer = (parts, report) => {
    const holders = new Set(parts.list('facts').map(({ item }) => item.holder));
    for (const { item, path } of parts.list('cast')) {
        if (holders.has(item.id) && item.deflections.length === 0) {
            report(`${path}.deflections`, `is empty, and "${item.id}" holds facts, so they will be asked things they do not know; give at least one way to say so`);
        }
    }
};
const factsPointAtThePack = (parts, report) => {
    for (const { item, path } of parts.list('facts')) {
        expectId(report, `${path}.holder`, item.holder, parts.ids('cast'), 'in the cast');
        expectId(report, `${path}.flaw`, item.flaw, parts.ids('panelOnly.flaws'), 'a planted flaw');
    }
};
const assetsPointAtThePack = (parts, report) => {
    const events = parts.ids('events');
    for (const { item, path } of parts.list('assets')) {
        if (item.from !== 'start')
            expectId(report, `${path}.from`, item.from, events, '"start" or an event');
        expectId(report, `${path}.opensIn`, item.opensIn, parts.surfaces, 'one of the pack\'s surfaces');
    }
};
const eventsPointAtThePack = (parts, report) => {
    const assets = parts.list('assets');
    for (const { item, path } of parts.list('events')) {
        expectId(report, `${path}.who`, item.who, parts.ids('cast'), 'in the cast');
        expectId(report, `${path}.assetId`, item.assetId, parts.ids('assets'), 'an asset');
        if ('after' in item.when)
            expectId(report, `${path}.when.after`, item.when.after, parts.ids('events'), 'an event');
        if ('on' in item.when)
            checkTrigger(parts, report, `${path}.when.on`, item.when.on);
        // The asset's own `from` is what makes it appear, so a drop that disagrees would hand over nothing new.
        const dropped = item.does === 'drop' ? assets.find((asset) => asset.item.id === item.assetId) : undefined;
        if (dropped && dropped.item.from !== item.id) {
            report(`${dropped.path}.from`, `is "${dropped.item.from}", but the event "${item.id}" drops this file; make it "${item.id}"`);
        }
    }
};
function checkTrigger(parts, report, path, on) {
    const { kind, ref } = (0, sessionLog_1.parseTrigger)(on);
    if (!(0, sessionLog_1.isSessionLogKind)(kind)) {
        report(path, `"${kind}" is not a kind of log entry; the kinds are ${Object.keys(sessionLog_1.SESSION_LOG_KINDS).join(', ')}`);
        return;
    }
    if (kind === 'scenario.ended')
        report(path, 'nothing happens after the round has ended, so this event never would');
    if (ref === undefined)
        return;
    const names = sessionLog_1.SESSION_LOG_KINDS[kind];
    if (names === 'nothing')
        report(path, `"${kind}" is not about one thing, so write it without ":${ref}"`);
    else if (names === 'agent-step') {
        const files = parts.list('workspace.agent.steps').map(({ item }) => item.file);
        if (!files.includes(ref))
            report(path, files.length ? `"${ref}" is not the file of a step; the steps are ${files.join(', ')}` : `"${ref}" is no step: this pack's agent does not work in steps`);
    }
    else if (names !== 'place')
        expectId(report, path, ref, parts.ids(TRIGGER_LISTS[names].path), TRIGGER_LISTS[names].what);
}
const TRIGGER_LISTS = {
    event: { path: 'events', what: 'an event' },
    fact: { path: 'facts', what: 'a fact' },
    cast: { path: 'cast', what: 'in the cast' },
    asset: { path: 'assets', what: 'an asset' },
    step: { path: 'groundwork.steps', what: 'a step of the groundwork' },
    decision: { path: 'panelOnly.decisions', what: 'a question about a decision' },
};
const eventsCanHappen = (parts, report) => {
    const events = new Map(parts.list('events').map((placed) => [placed.item.id, placed]));
    const arrivesWith = new Map(parts.list('assets').map(({ item }) => [item.id, item.from]));
    const cleared = new Set();
    for (const start of events.keys()) {
        const chain = [];
        let next = start;
        while (next !== undefined && events.has(next) && !cleared.has(next) && !chain.includes(next)) {
            chain.push(next);
            next = waitsFor(events.get(next).item, arrivesWith);
        }
        if (next !== undefined && chain.includes(next)) {
            const circle = chain.slice(chain.indexOf(next));
            const steps = circle.map((id, index) => `"${id}" waits for "${circle[(index + 1) % circle.length]}"`);
            report(`${events.get(next).path}.when`, `closes a circle: ${steps.join(' and ')}, so none of it can ever happen`);
        }
        chain.forEach((id) => cleared.add(id));
    }
};
/** The event that has to come first, when there is one: named outright, or bringing the file whose opening is waited for. */
function waitsFor({ when }, arrivesWith) {
    if ('after' in when)
        return when.after;
    if ('at' in when)
        return undefined;
    const { kind, ref } = (0, sessionLog_1.parseTrigger)(when.on);
    if (kind === 'scenario.event-fired' || kind === 'scenario.event-skipped')
        return ref;
    return kind === 'asset.opened' && ref !== undefined ? arrivesWith.get(ref) : undefined;
}
const eventsFitTheRound = (parts, report) => {
    const { minutes, groundwork } = parts;
    if (minutes === undefined)
        return;
    if (groundwork >= minutes)
        report('groundwork.atMost', `is minute ${groundwork}, and the round is ${minutes} minutes long`);
    const placed = parts.list('events');
    const events = new Map(placed.map(({ item }) => [item.id, item]));
    const earliest = (event) => groundwork + (0, packMinute_1.packMinute)(event, events).minute;
    for (const { item, path } of placed) {
        const minute = earliest(item);
        if (minute <= minutes)
            continue;
        const before = 'after' in item.when ? events.get(item.when.after) : undefined;
        if (before && earliest(before) > minutes)
            continue; // The event it follows has the message already.
        report(`${path}.when`, `puts "${item.id}" at minute ${minute}${before ? ' at the earliest' : ''}${groundwork > 0 ? `, after ${groundwork} of groundwork` : ''}, and the round is ${minutes} minutes long`);
    }
};
const workspaceFilesHaveRoom = (parts, report) => {
    const targets = parts.list('workspace.files').map(({ item, path }) => ({ value: item.to, path: `${path}.to` }));
    reportTwice(report, targets, (to, first) => `"${to}" is already where ${parts.show(first)} puts a file`);
};
const agentAsksOneWay = (parts, report) => {
    const steps = parts.list('workspace.agent.steps');
    if (steps.length === 0)
        return;
    if (parts.list('workspace.agent.gate').length > 0)
        report('workspace.agent.gate', 'is there beside workspace.agent.steps: an agent waits for files or works in steps, not both');
    reportTwice(report, steps.map(({ item, path }) => ({ value: item.file, path: `${path}.file` })), (file, first) => `"${file}" is already the file of ${parts.show(first)}`);
    const lists = steps.filter(({ item }) => item.tasks);
    for (const { path } of lists.slice(1))
        report(`${path}.tasks`, `makes a second checklist, and ${parts.show(`${lists[0].path}.tasks`)} is one already`);
};
const rubricsMatchCompetencies = (parts, report) => {
    const rubric = parts.list('panelOnly.rubric');
    for (const { item, path } of rubric) {
        expectId(report, `${path}.competencyId`, item.competencyId, parts.ids('competencies'), 'a competency of this pack');
    }
    const judged = rubric.map(({ item, path }) => ({ value: item.competencyId, path: `${path}.competencyId` }));
    reportTwice(report, judged, (id, first) => `"${id}" is already judged at ${parts.show(first)}`);
};
const visitsCanHappen = (parts, report) => {
    const placed = parts.list('events');
    const events = new Map(placed.map(({ item }) => [item.id, item]));
    const stages = parts.ids('stages') ?? [];
    for (const { item, path } of placed) {
        if (item.does !== 'visit') {
            if (item.visit)
                report(`${path}.visit`, `is only for an event with "does": "visit", and "${item.id}" is a "${item.does}"`);
            continue;
        }
        if (item.mode !== 'cue')
            report(`${path}.mode`, `is "${item.mode}"; a visit waits for the lead to let them in, so make it "cue"`);
        for (const field of ['text', 'assetId']) {
            if (item[field] !== undefined)
                report(`${path}.${field}`, 'is not said or handed over in a visit; what they say is in "visit"');
        }
        if (!item.visit)
            continue;
        const points = item.visit.points.map((point, index) => ({ value: point.id, path: `${path}.visit.points[${index}].id` }));
        reportTwice(report, points, (id, first) => `"${id}" is already the id at ${parts.show(first)}; every point of a visit has its own`);
        if (item.visit.maxLines < item.visit.points.length + 1) {
            report(`${path}.visit.maxLines`, `is ${item.visit.maxLines}, and ${item.visit.points.length} points need at least ${item.visit.points.length + 1} lines: one to come in with and one each`);
        }
        expectId(report, `${path}.visit.stage`, item.visit.stage, stages, 'a stage');
        if (stages.length > 0 && item.visit.stage === undefined && !(0, packMinute_1.packMinute)(item, events).known) {
            report(`${path}.visit.stage`, `is missing: "${item.id}" waits for something the participant does, so no minute says which stage it belongs to; the stages are ${quoted(stages)}`);
        }
        if (item.visit.needs === 'release' && !parts.has('release'))
            report(`${path}.visit.needs`, 'waits for a release, and the pack has none to make');
    }
};
const stagesAreInOrder = (parts, report) => {
    const { minutes } = parts;
    const stages = parts.list('stages');
    stages.forEach(({ item, path }, index) => {
        const before = stages[index - 1]?.item;
        if (before && item.at <= before.at)
            report(`${path}.at`, `is minute ${item.at}, and "${before.id}" before it begins at ${before.at}; stages are in the order they happen`);
        if (minutes !== undefined && item.at >= minutes)
            report(`${path}.at`, `is minute ${item.at}, and the round is ${minutes} minutes long`);
    });
};
const releaseHasAWorkspace = (parts, report) => {
    if (parts.has('release') && !parts.has('workspace'))
        report('release', 'needs a workspace: it is a file of the workspace that is released');
};
const changesCanBeMade = (parts, report) => {
    for (const { item, path } of parts.list('events')) {
        if (item.does !== 'change') {
            if (item.run !== undefined)
                report(`${path}.run`, `is only for an event with "does": "change", and "${item.id}" is a "${item.does}"`);
            continue;
        }
        if (!parts.has('workspace'))
            report(`${path}.does`, 'changes something in the workspace, and the pack has none');
        if (item.who !== undefined && item.text === undefined)
            report(`${path}.text`, `is missing: "${item.who}" makes this change, so say what they tell the participant`);
    }
};
const whatIsWatchedCanBeSeen = (parts, report) => {
    const files = parts.list('workspace.files').map(({ item }) => item.to);
    const watched = [
        ...parts.list('panelOnly.checks').flatMap(({ item, path }) => [{ what: item.done, path: `${path}.done` }, { what: item.before, path: `${path}.before` }]),
        ...parts.list('panelOnly.decisions').map(({ item, path }) => ({ what: item.when, path: `${path}.when` })),
        ...parts.list('groundwork.steps').map(({ item, path }) => ({ what: item.done, path: `${path}.done` })),
    ];
    for (const { what, path } of watched) {
        for (const [key, value] of Object.entries((what ?? {}))) {
            const at = `${path}.${key}`;
            if (key === 'asks')
                expectId(report, at, value, parts.ids('facts'), 'a fact');
            else if (key === 'accepts') {
                const steps = parts.list('workspace.agent.steps').map(({ item }) => item.file);
                if (!steps.includes(value))
                    report(at, steps.length ? `"${value}" is not the file of a step; the steps are ${steps.join(', ')}` : `"${value}" is no step: this pack's agent does not work in steps`);
            }
            // A path may be of a file nobody has made yet, and a host names places of its own ("sheet:teams"). A plain word has to be an id.
            else if (key === 'opens' && !/[./:]/.test(value) && !files.includes(value))
                expectId(report, at, value, parts.ids('assets'), 'an asset, or a path in the workspace');
            else if (key === 'run' || key === 'prints' || key === 'says') {
                const problem = patternProblem(value);
                if (problem)
                    report(at, problem);
            }
        }
    }
};
const decisionsMatchCompetencies = (parts, report) => {
    for (const { item, path } of parts.list('panelOnly.decisions')) {
        expectId(report, `${path}.competencyId`, item.competencyId, parts.ids('competencies'), 'a competency of this pack');
    }
};
function patternProblem(source) {
    try {
        return (0, checks_1.checkPattern)(source).test('') ? `"${source}" matches everything, so it would show nothing` : undefined;
    }
    catch (error) {
        return `"${source}" is not a pattern: ${error instanceof Error ? error.message : String(error)}`;
    }
}
const CHECKS = [
    idsAreUnique, eventIdsAreFree, castCanAnswer, factsPointAtThePack, assetsPointAtThePack, eventsPointAtThePack,
    eventsCanHappen, eventsFitTheRound, workspaceFilesHaveRoom, agentAsksOneWay, rubricsMatchCompetencies,
    visitsCanHappen, stagesAreInOrder, releaseHasAWorkspace, changesCanBeMade, whatIsWatchedCanBeSeen, decisionsMatchCompetencies,
];
//# sourceMappingURL=validatePack.js.map