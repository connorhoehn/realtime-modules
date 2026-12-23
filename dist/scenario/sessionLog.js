"use strict";
// The session log: one append-only list of what happened in a round. The engine
// keeps no state of its own; `reduceScenario` reads this list every time.
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_LOG_KINDS = void 0;
exports.isSessionLogKind = isSessionLogKind;
exports.parseTrigger = parseTrigger;
exports.matchesTrigger = matchesTrigger;
/**
 * Every kind the engine knows, and what its `ref` names. A trigger may use any
 * of them, and `validatePack` checks the ones that name a part of the pack.
 * `place` is the host's own name for where it happened: a file, a cell, a surface.
 * `agent-step` is the file of one of the steps the pack's agent works in.
 */
exports.SESSION_LOG_KINDS = {
    'scenario.started': 'nothing',
    'scenario.event-fired': 'event',
    'scenario.event-held': 'event',
    'scenario.event-released': 'event',
    'scenario.event-skipped': 'event',
    'scenario.fact-answered': 'fact',
    'scenario.fact-deflected': 'cast',
    'scenario.pace': 'nothing',
    'scenario.event-later': 'event',
    'scenario.steered': 'cast',
    'scenario.thanked': 'cast',
    'scenario.ended': 'nothing',
    'cast.introduced': 'nothing',
    'cast.joined': 'cast',
    'cast.said': 'cast',
    'cast.left': 'cast',
    'cast.hand': 'cast',
    'cast.passed': 'cast',
    'scenario.asked-around': 'nothing',
    'scenario.step-done': 'step',
    'scenario.groundwork-over': 'nothing',
    'scenario.decision-raised': 'decision',
    'scenario.decision-asked': 'decision',
    'scenario.decision-passed': 'decision',
    'scenario.change-offered': 'event',
    'scenario.change-passed': 'event',
    'release.made': 'nothing',
    'release.ran': 'nothing',
    'asset.opened': 'asset',
    focus: 'place',
    edit: 'place',
    run: 'place',
    'agent.prompt': 'place',
    'agent.action': 'place',
    'agent.result': 'place',
    /** A step before code was accepted as its file read, or opened again (`data.action`). */
    'agent.step': 'agent-step',
    'milo.action': 'place',
};
function isSessionLogKind(kind) {
    return Object.hasOwn(exports.SESSION_LOG_KINDS, kind);
}
/** `"asset.opened:teams"` as `{ kind, ref }`. Everything after the first colon is the ref, so a ref may hold colons. */
function parseTrigger(on) {
    const colon = on.indexOf(':');
    return colon < 0 ? { kind: on } : { kind: on.slice(0, colon), ref: on.slice(colon + 1) };
}
/**
 * Whether an entry sets a trigger off. The panel opening a file to look at it
 * is not the participant opening it, so what the panel does in the room never
 * counts; its commands to the round (`scenario.*`) and to the cast (`cast.*`) do,
 * and so does a step it accepts: that is a decision about the work, whoever makes it.
 */
function matchesTrigger(trigger, entry) {
    if (entry.kind !== trigger.kind)
        return false;
    if (trigger.ref !== undefined && entry.ref !== trigger.ref)
        return false;
    return entry.actor.kind !== 'panel' || /^(scenario|cast)\.|^agent\.step$/.test(entry.kind);
}
//# sourceMappingURL=sessionLog.js.map