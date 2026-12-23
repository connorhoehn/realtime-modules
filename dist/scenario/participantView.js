"use strict";
// The one door between a pack and the participant. Everything below is built by
// naming what goes out, field by field, and never by copying an object and
// taking things away: a field added to a pack tomorrow stays inside until
// someone writes its name here.
Object.defineProperty(exports, "__esModule", { value: true });
exports.participantView = participantView;
function participantView(pack, state) {
    const begun = state.status !== 'waiting';
    const fired = new Map(state.events.flatMap(({ event, status, settled }) => (status === 'fired' && settled ? [[event.id, settled]] : [])));
    const told = new Map(state.facts.flatMap(({ factId, answered }) => (answered ? [[factId, answered]] : [])));
    const inOrder = (items, happened) => (items.flatMap((item) => {
        const moment = happened.get(item.id);
        return moment ? [{ item, at: moment.at, seq: moment.seq }] : [];
    }).sort((a, b) => a.seq - b.seq));
    return {
        id: pack.id,
        title: pack.title,
        status: state.status,
        minutes: pack.minutes,
        minutesLeft: Math.max(0, pack.minutes - state.clock.minute) * state.clock.pace,
        at: state.clock.at,
        surfaces: [...pack.surfaces],
        ...(begun ? { brief: pack.brief } : {}),
        cast: begun ? pack.cast.map(({ id, name, role, side, portrait }) => ({ id, name, role, side, portrait })) : [],
        assets: pack.assets
            .filter(({ from }) => begun && (from === 'start' || fired.has(from)))
            .map(({ id, title, kind, opensIn }) => ({ id, title, kind, ...(opensIn === undefined ? {} : { opensIn }) })),
        ...(begun && state.groundwork ? {
            groundwork: { steps: state.groundwork.steps.map(({ id, text, done }) => ({ id, text, done: done !== undefined })), over: state.groundwork.over !== undefined },
        } : {}),
        events: inOrder(pack.events, fired).map(({ item: { id, does, who, text, assetId }, at }) => ({
            id,
            at,
            does,
            ...(who === undefined ? {} : { who }),
            // What a change is called, when nobody makes it, is for the lead.
            ...(text === undefined || (does === 'change' && who === undefined) ? {} : { text }),
            ...(assetId === undefined ? {} : { assetId }),
        })),
        facts: inOrder(pack.facts, told).map(({ item: { id, holder, text }, at }) => ({ id, at, holder, text })),
        deflections: state.deflections.flatMap(({ castId, index, said }) => {
            const text = pack.cast.find(({ id }) => id === castId)?.deflections[index];
            return text === undefined ? [] : [{ castId, at: said.at, text }];
        }),
        inRoom: state.here ? [{ castId: state.here.castId, since: state.here.since.at }] : [],
        said: state.said.map(({ castId, text, said }) => ({ castId, at: said.at, text })),
        introduced: state.introduced !== undefined,
        ...(begun && pack.release ? { release: { file: pack.release.file, provides: pack.release.provides, says: pack.release.says } } : {}),
        releases: state.releases.map(({ version, made, ok, problem }) => ({
            version,
            at: made.at,
            ...(ok === undefined ? {} : { started: ok }),
            ...(ok === false && problem !== undefined ? { problem } : {}),
        })),
    };
}
//# sourceMappingURL=participantView.js.map