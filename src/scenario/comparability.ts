import type { EventId } from './ScenarioPack';
import type { ScenarioEventStatus, ScenarioHold, ScenarioPace, ScenarioState } from './ScenarioState';

/** An event this many round minutes after its time counts as late, and as early before it. Less is the pause before a line is spoken. */
export const LATE_AFTER_MINUTES = 1;

/** A visit has been faced once somebody was let in. */
const HAPPENED: readonly ScenarioEventStatus[] = ['fired', 'in', 'left'];

export interface EventShift {
  eventId: EventId;
  /** How far from its planned minute it fired, always positive. */
  minutes: number;
}

export interface Comparability {
  /** Whether every required event was faced. Before the end this says how it stands so far. */
  comparable: boolean;
  required: number;
  faced: number;
  /** The required events the participant did not face: skipped, never reached, or, while the round runs, still to come. */
  notFaced: EventId[];
  late: EventShift[];
  early: EventShift[];
  /** Events held by themselves, with each hold's length and reason. */
  held: { eventId: EventId; holds: ScenarioHold[] }[];
  skipped: { eventId: EventId; required: boolean; reason?: string }[];
  /** Points of the visits that happened and were not raised, so this participant was not asked them. */
  notRaised: { eventId: EventId; points: string[] }[];
  /** Times the whole round stood still. Nobody lost working time, so these make nothing late. */
  pauses: ScenarioHold[];
  paces: ScenarioPace[];
}

/**
 * How far this round can be set beside others of the same pack version. It
 * counts what happened to the events and says nothing about how the participant
 * did.
 */
export function comparability(state: ScenarioState): Comparability {
  const required = state.events.filter(({ event }) => event.required);
  const notFaced = required.filter(({ status }) => !HAPPENED.includes(status)).map(({ event }) => event.id);
  const shifts = state.events.flatMap(({ event, status, settled, plannedMinute }) => (
    HAPPENED.includes(status) && settled && plannedMinute !== undefined
      ? [{ eventId: event.id, minutes: settled.minute - plannedMinute }]
      : []
  ));
  return {
    comparable: notFaced.length === 0,
    required: required.length,
    faced: required.length - notFaced.length,
    notFaced,
    late: shifts.filter(({ minutes }) => minutes >= LATE_AFTER_MINUTES),
    early: shifts.filter(({ minutes }) => minutes <= -LATE_AFTER_MINUTES)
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
