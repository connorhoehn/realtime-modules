"use strict";
// What a participant can be seen to do, as a list that fills in while a round
// runs: done, missed, or still open. It reads the session log and nothing else,
// so it says that something happened and never how well.
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkPattern = exports.SPOKEN_KIND = void 0;
exports.checkStandings = checkStandings;
exports.newlySeen = newlySeen;
/** The kind of an entry with a line somebody said, in `data.text`. The engine writes none: a host that keeps a transcript hands its lines in like this. */
exports.SPOKEN_KIND = 'said';
/** How a pattern of a check is read: capitals make no difference, and `^` and `$` are the ends of each line. */
const checkPattern = (source) => new RegExp(source, 'im');
exports.checkPattern = checkPattern;
/**
 * How each check of the pack stands. `entries` are the round's so far in the
 * order they happened, the session log's and whatever else the host has (what
 * was said, runs of its own). What comes after the round's end is passed over.
 */
function checkStandings(pack, entries) {
    const end = entries.findIndex(({ kind }) => kind === 'scenario.ended');
    const during = end < 0 ? entries : entries.slice(0, end);
    return (pack.panelOnly.checks ?? []).map(({ id, text, done, before }) => {
        const isDone = seen(pack, done);
        const isTooLate = before ? seen(pack, before) : () => false;
        // One entry may be both, and then it was in time.
        const by = during.find((entry) => isDone(entry) || isTooLate(entry));
        if (by)
            return { id, text, state: isDone(by) ? 'done' : 'missed', by };
        return { id, text, state: end < 0 ? 'open' : 'missed' };
    });
}
/**
 * What the entries show for the first time: steps of the groundwork that are
 * done, and questions about a decision. The host appends these. `entries` are
 * as in `checkStandings`; a `seq` is kept as what the question is about.
 */
function newlySeen(pack, state, entries) {
    if (state.status !== 'running')
        return [];
    const actor = { kind: 'system', id: 'scenario' };
    const done = new Set(state.groundwork?.steps.filter((step) => step.done).map(({ id }) => id));
    const raised = new Set(state.decisions.map(({ id }) => id));
    return [
        ...(pack.groundwork?.steps ?? []).filter((step) => !done.has(step.id) && entries.some(seen(pack, step.done)))
            .map((step) => ({ actor, kind: 'scenario.step-done', ref: step.id })),
        ...(pack.panelOnly.decisions ?? []).filter(({ id }) => !raised.has(id)).flatMap(({ id, when }) => {
            const entry = entries.find(seen(pack, when));
            return entry ? [{ actor, kind: 'scenario.decision-raised', ref: id, ...(entry.seq === undefined ? {} : { data: { because: entry.seq } }) }] : [];
        }),
    ];
}
/**
 * Whether an entry is the thing a check looks for. What the participant did
 * counts, and what their agent ran or changed for them. What the panel does in
 * the room never does.
 */
function seen(pack, what) {
    if ('run' in what) {
        const command = (0, exports.checkPattern)(what.run);
        const output = what.prints === undefined ? undefined : (0, exports.checkPattern)(what.prints);
        return (entry) => ran(entry) && command.test(word(entry, 'command') || word(entry, 'code') || (entry.ref ?? ''))
            && (!output || output.test(word(entry, 'output')));
    }
    if ('edits' in what) {
        const { edits, by } = what;
        return (entry) => changed(entry) && (!by || (by === 'agent') === (entry.kind === 'agent.action')) && (entry.ref === edits || (edits.endsWith('/') && !!entry.ref?.startsWith(edits)));
    }
    if ('asks' in what) {
        return ({ kind, ref, data }) => (kind === 'scenario.fact-answered' && ref === what.asks) || (kind === 'cast.said' && data?.fact === what.asks);
    }
    if ('opens' in what) {
        const path = pack.assets.find(({ id }) => id === what.opens)?.path;
        const places = [what.opens, ...(pack.workspace?.files ?? []).filter((file) => file.path === path).map(({ to }) => to)];
        return (entry) => entry.actor.kind === 'candidate' && ['asset.opened', 'focus'].includes(entry.kind) && places.includes(entry.ref ?? '');
    }
    if ('accepts' in what) {
        return ({ kind, ref, data }) => kind === 'agent.step' && ref === what.accepts && data?.action === 'accepted';
    }
    const words = (0, exports.checkPattern)(what.says);
    return (entry) => entry.kind === exports.SPOKEN_KIND && entry.actor.kind === 'candidate' && words.test(word(entry, 'text'));
}
const word = ({ data }, key) => (typeof data?.[key] === 'string' ? data[key] : '');
/** A run of the participant's, or a command of their agent's. */
const ran = (entry) => (entry.kind === 'run' && entry.actor.kind === 'candidate') || (entry.kind === 'agent.action' && word(entry, 'command') !== '');
/** An edit of the participant's, or a tool their agent changed a file with. A tool that was refused changed nothing. */
const changed = ({ kind, actor, data }) => ((kind === 'edit' && actor.kind === 'candidate') || (kind === 'agent.action' && data?.stage === 'write' && data.ok !== false));
//# sourceMappingURL=checks.js.map