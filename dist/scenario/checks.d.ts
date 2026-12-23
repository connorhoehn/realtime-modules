import type { ScenarioPack } from './ScenarioPack';
import type { SessionLogDraft } from './sessionLog';
/** The kind of an entry with a line somebody said, in `data.text`. The engine writes none: a host that keeps a transcript hands its lines in like this. */
export declare const SPOKEN_KIND = "said";
export interface CheckStanding<E = SessionLogDraft> {
    id: string;
    text: string;
    /** `missed`: something it had to come before came first, or the round ended without it. */
    state: 'done' | 'missed' | 'open';
    /** The entry that settled it. Missing while it is open, and when only the end did. */
    by?: E;
}
/** How a pattern of a check is read: capitals make no difference, and `^` and `$` are the ends of each line. */
export declare const checkPattern: (source: string) => RegExp;
/**
 * How each check of the pack stands. `entries` are the round's so far in the
 * order they happened, the session log's and whatever else the host has (what
 * was said, runs of its own). What comes after the round's end is passed over.
 */
export declare function checkStandings<E extends SessionLogDraft>(pack: ScenarioPack, entries: readonly E[]): CheckStanding<E>[];
//# sourceMappingURL=checks.d.ts.map