import type { PackEvent, ScenarioPack } from './ScenarioPack';
import type { ScenarioState } from './ScenarioState';
import { type SessionLogEntry } from './sessionLog';
/** The round at `now` (milliseconds). The log may be in any order and may hold an entry more than once. */
export declare function reduceScenario(pack: ScenarioPack, log: readonly SessionLogEntry[], now: number): ScenarioState;
/** The events to fire now, the longest due first. A `cue` event that is due is not here: it waits for the lead. */
export declare function dueEvents(state: ScenarioState): PackEvent[];
//# sourceMappingURL=reduceScenario.d.ts.map