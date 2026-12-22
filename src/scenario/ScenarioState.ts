// What `reduceScenario` answers: the round as it stands at one moment. It holds
// the pack's events and who did what, so it is for the server and the panel;
// `participantView` makes the part a participant may have.
//
// Two clocks appear here. A `minute` is on the round's clock: it starts at 0,
// stops while the whole round is held, and runs slower or faster with the pace.
// An `at` is the time of day, in milliseconds.

import type { CastId, FactId, PackEvent } from './ScenarioPack';
import type { SessionLogActor } from './sessionLog';

export type ScenarioStatus = 'waiting' | 'running' | 'held' | 'ended';

export type ScenarioEventStatus = 'pending' | 'due' | 'held' | 'fired' | 'skipped';

/** One log entry that changed the round: when, by whom, and why. */
export interface ScenarioMoment {
  /** The entry's place in the log. A server that fires an event acts on it only when this is its own entry's `seq`. */
  seq: number;
  at: number;
  minute: number;
  by: SessionLogActor;
  reason?: string;
}

export interface ScenarioHold {
  from: ScenarioMoment;
  /** Missing while the hold is still on. */
  to?: ScenarioMoment;
  /** How long it lasted, or has lasted so far, by the time of day. */
  minutes: number;
}

export interface ScenarioEventState {
  event: PackEvent;
  status: ScenarioEventStatus;
  /** The minute the pack set for it, before any hold. Missing until what it waits for has happened. */
  plannedMinute?: number;
  /**
   * The minute it comes due, with its own holds counted. While it waits for
   * another event this is the minute expected if nothing else moves; missing
   * when nobody can say, because its trigger has not been seen.
   */
  dueMinute?: number;
  /** Holds on this event alone. A hold on the whole round is in `ScenarioState.holds`. */
  holds: ScenarioHold[];
  /** When it fired or was skipped. */
  settled?: ScenarioMoment;
}

export interface ScenarioFactState {
  factId: FactId;
  /** The first time it was told. */
  answered?: ScenarioMoment;
}

export interface ScenarioCastState {
  castId: CastId;
  /** Which of the member's `deflections` is said next. Missing when the member has none. */
  nextDeflection?: number;
}

/** A time somebody was asked what they do not know, and said so. */
export interface ScenarioDeflection {
  castId: CastId;
  /** Which of the member's `deflections` was said. */
  index: number;
  said: ScenarioMoment;
}

export interface ScenarioPace {
  /** 1.25 gives a quarter more time: each minute of the pack takes 1.25 minutes by the time of day. */
  factor: number;
  set: ScenarioMoment;
}

export interface ScenarioClock {
  /** The round's minute at `at`. It may pass the pack's `minutes`: only a person ends a round. */
  minute: number;
  /** The moment this state describes. With `running` and `pace` a page can keep its own clock moving between reads. */
  at: number;
  running: boolean;
  pace: number;
  startedAt?: number;
  endedAt?: number;
}

export interface ScenarioState {
  packId: string;
  version: string;
  /** The planned length, in round minutes. */
  minutes: number;
  status: ScenarioStatus;
  clock: ScenarioClock;
  /** In the pack's order. */
  events: ScenarioEventState[];
  facts: ScenarioFactState[];
  cast: ScenarioCastState[];
  /** In the order they were said. */
  deflections: ScenarioDeflection[];
  /** Holds on the whole round. */
  holds: ScenarioHold[];
  paces: ScenarioPace[];
}
