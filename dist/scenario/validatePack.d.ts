import type { ScenarioPack } from './ScenarioPack';
import { type SchemaProblem } from './schema';
/** `path` is where in the pack (`events[2].when.at`); the message reads on from it. */
export type PackProblem = SchemaProblem;
export type PackValidation = {
    ok: true;
    pack: ScenarioPack;
} | {
    ok: false;
    problems: PackProblem[];
};
export declare function validatePack(input: unknown): PackValidation;
/** Everything wrong with a pack. `show` writes a place the way the reader knows it, in the paths and inside the messages. */
export declare function findProblems(input: unknown, show: (path: string) => string): PackProblem[];
//# sourceMappingURL=validatePack.d.ts.map