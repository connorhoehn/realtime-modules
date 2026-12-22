import type { CastId, ScenarioPack } from './ScenarioPack';
export interface CastLine {
    castId: CastId;
    text: string;
}
/**
 * Every line a character can say, in the exact words: the events they speak in,
 * then the facts they hold, then their ways of not knowing, each text once per
 * character. Whatever records the lines, checks that none is missing or plays
 * them reads this list, so they cannot disagree.
 *
 * For the facilitator's side only: it holds events that have not happened and
 * facts nobody has asked for.
 */
export declare function castLines(pack: ScenarioPack): CastLine[];
//# sourceMappingURL=castLines.d.ts.map