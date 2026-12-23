// The one door between a pack and the participant. Everything below is built by
// naming what goes out, field by field, and never by copying an object and
// taking things away: a field added to a pack tomorrow stays inside until
// someone writes its name here.

import type { AssetId, CastId, EventId, FactId, CastMember, PackAsset, PackEvent, ScenarioPack, SurfaceId } from './ScenarioPack';
import type { ScenarioState, ScenarioStatus } from './ScenarioState';

export interface ParticipantCastMember {
  id: CastId;
  name: string;
  role: string;
  side: CastMember['side'];
  portrait: string;
}

/** A file the participant has. Its path stays inside; the host serves it by id. */
export interface ParticipantAsset {
  id: AssetId;
  title: string;
  kind: PackAsset['kind'];
  opensIn?: SurfaceId;
}

/** Something that has happened. */
export interface ParticipantEvent {
  id: EventId;
  /** When, in milliseconds. */
  at: number;
  does: PackEvent['does'];
  who?: CastId;
  text?: string;
  assetId?: AssetId;
}

/** Something a character told the participant when asked. */
export interface ParticipantFact {
  id: FactId;
  at: number;
  holder: CastId;
  text: string;
}

/** Somebody was asked what they do not know, and said so. */
export interface ParticipantDeflection {
  castId: CastId;
  at: number;
  text: string;
}

/** Something a character said while they were in the room. */
export interface ParticipantLine {
  castId: CastId;
  at: number;
  text: string;
}

/** One version the participant released. How it did is for whoever tried it to say. */
export interface ParticipantRelease {
  version: number;
  at: number;
  /** Missing until it was tried. */
  started?: boolean;
  /** Why it did not start, in one line. */
  problem?: string;
}

export interface ParticipantScenario {
  id: string;
  title: string;
  /** `held` when the whole round stands still. A hold on one event is between the panel and the clock. */
  status: ScenarioStatus;
  /** The planned length, in minutes. */
  minutes: number;
  /** What is left of it by the time of day, with the pace counted. 0 when it has run over. */
  minutesLeft: number;
  /** The moment `minutesLeft` was right, in milliseconds. */
  at: number;
  surfaces: SurfaceId[];
  /** Missing before the start, like the cast and the files, so nobody gets a head start. */
  brief?: string;
  cast: ParticipantCastMember[];
  assets: ParticipantAsset[];
  /** What to do before the team comes in, when the round begins like that. */
  groundwork?: { steps: { id: string; text: string; done: boolean }[]; over: boolean };
  /** In the order they happened. */
  events: ParticipantEvent[];
  facts: ParticipantFact[];
  deflections: ParticipantDeflection[];
  /** Which characters are in the room now. */
  inRoom: { castId: CastId; since: number }[];
  /** What they said while they were in, in order. */
  said: ParticipantLine[];
  /** Whether the team has been introduced. */
  introduced: boolean;
  /** What there is to release, when the round has it. */
  release?: { file: string; provides: string; says: string };
  /** In the order they were made. */
  releases: ParticipantRelease[];
}

export function participantView(pack: ScenarioPack, state: ScenarioState): ParticipantScenario {
  const begun = state.status !== 'waiting';
  const fired = new Map(state.events.flatMap(({ event, status, settled }) => (
    status === 'fired' && settled ? [[event.id, settled] as const] : []
  )));
  const told = new Map(state.facts.flatMap(({ factId, answered }) => (answered ? [[factId, answered] as const] : [])));
  const inOrder = <T extends { id: string }>(items: T[], happened: Map<string, { seq: number; at: number }>): { item: T; at: number }[] => (
    items.flatMap((item) => {
      const moment = happened.get(item.id);
      return moment ? [{ item, at: moment.at, seq: moment.seq }] : [];
    }).sort((a, b) => a.seq - b.seq)
  );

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
