"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.packMinute = packMinute;
/**
 * The minute a pack puts an event at (from the end of its groundwork, when it has one), following the events it comes after. An
 * event that waits for the participant can come at once, so its chain counts
 * from 0, and `known` says that this is only the earliest it can be.
 */
function packMinute(event, events, seen = []) {
    const { when } = event;
    if ('at' in when)
        return { minute: when.at, known: true };
    if ('on' in when)
        return { minute: 0, known: false };
    const before = events.get(when.after);
    if (!before || seen.includes(before.id))
        return { minute: when.minutes, known: false };
    const { minute, known } = packMinute(before, events, [...seen, event.id]);
    return { minute: minute + when.minutes, known };
}
//# sourceMappingURL=packMinute.js.map