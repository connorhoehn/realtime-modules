import type { EventId, PackEvent } from './ScenarioPack';
/**
 * The minute a pack puts an event at (from the end of its groundwork, when it has one), following the events it comes after. An
 * event that waits for the participant can come at once, so its chain counts
 * from 0, and `known` says that this is only the earliest it can be.
 */
export declare function packMinute(event: PackEvent, events: ReadonlyMap<EventId, PackEvent>, seen?: readonly EventId[]): {
    minute: number;
    known: boolean;
};
//# sourceMappingURL=packMinute.d.ts.map