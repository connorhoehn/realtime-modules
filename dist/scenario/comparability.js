"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LATE_AFTER_MINUTES = void 0;
exports.comparability = comparability;
/** An event this many round minutes after its time counts as late, and as early before it. Less is the pause before a line is spoken. */
exports.LATE_AFTER_MINUTES = 1;
/** A visit has been faced once somebody was let in. */
const HAPPENED = ['fired', 'in', 'left'];
/**
 * How far this round can be set beside others of the same pack version. It
 * counts what happened to the events and says nothing about how the participant
 * did.
 */
function comparability(state) {
    const required = state.events.filter(({ event }) => event.required);
    const notFaced = required.filter(({ status }) => !HAPPENED.includes(status)).map(({ event }) => event.id);
    const shifts = state.events.flatMap(({ event, status, settled, plannedMinute }) => (HAPPENED.includes(status) && settled && plannedMinute !== undefined
        ? [{ eventId: event.id, minutes: settled.minute - plannedMinute }]
        : []));
    return {
        comparable: notFaced.length === 0,
        required: required.length,
        faced: required.length - notFaced.length,
        notFaced,
        late: shifts.filter(({ minutes }) => minutes >= exports.LATE_AFTER_MINUTES),
        early: shifts.filter(({ minutes }) => minutes <= -exports.LATE_AFTER_MINUTES)
            .map(({ eventId, minutes }) => ({ eventId, minutes: -minutes })),
        held: state.events.filter(({ holds }) => holds.length > 0).map(({ event, holds }) => ({ eventId: event.id, holds })),
        skipped: state.events.filter(({ status }) => status === 'skipped').map(({ event, settled }) => ({
            eventId: event.id,
            required: event.required,
            ...(settled?.reason === undefined ? {} : { reason: settled.reason }),
        })),
        notRaised: state.events.flatMap(({ event, visit, status }) => {
            const points = HAPPENED.includes(status) ? (visit?.points ?? []).filter(({ made }) => !made).map(({ id }) => id) : [];
            return points.length > 0 ? [{ eventId: event.id, points }] : [];
        }),
        pauses: state.holds,
        paces: state.paces,
    };
}
//# sourceMappingURL=comparability.js.map