import type { CastId, ScenarioPack } from './ScenarioPack';
export interface CastLine {
    castId: CastId;
    text: string;
}
/**
 * Every stored line a character can say, in the exact words: who they are, the
 * events they speak in (a visit's first line, its points and its last), then the
 * facts they hold, then their ways of not knowing, each text once per character.
 * Whatever records the lines, checks that none is missing or plays them reads
 * this list, so they cannot disagree. What a visitor says in words written
 * during the round is in the session log and not here.
 *
 * For the facilitator's side only: it holds events that have not happened and
 * facts nobody has asked for.
 */
export declare function castLines(pack: ScenarioPack): CastLine[];
//# sourceMappingURL=castLines.d.ts.map