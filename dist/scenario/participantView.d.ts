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
    groundwork?: {
        steps: {
            id: string;
            text: string;
            done: boolean;
        }[];
        over: boolean;
    };
    /** In the order they happened. */
    events: ParticipantEvent[];
    facts: ParticipantFact[];
    deflections: ParticipantDeflection[];
    /** Which characters are in the room now. */
    inRoom: {
        castId: CastId;
        since: number;
    }[];
    /** What they said while they were in, in order. */
    said: ParticipantLine[];
    /** Whether the team has been introduced. */
    introduced: boolean;
    /** What there is to release, when the round has it. */
    release?: {
        file: string;
        provides: string;
        says: string;
    };
    /** In the order they were made. */
    releases: ParticipantRelease[];
}
export declare function participantView(pack: ScenarioPack, state: ScenarioState): ParticipantScenario;
//# sourceMappingURL=participantView.d.ts.map