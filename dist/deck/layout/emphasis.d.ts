import type { DeckEmphasis, DeckRun } from '../DeckSpec';
import { type DeckThemeSpec } from './themes';
import type { Measurer } from './metrics';
import type { LayoutFinding, RunLook, SceneElement } from './scene';
/**
 * The colours under a text element: the topmost filled rect, ellipse or path
 * drawn before it that holds the text's centre (both stops of a gradient), else
 * the slide background.
 */
export declare function fillsUnder(elements: readonly SceneElement[], index: number, background: string): string[];
/** The look of one emphasis on text of colour `ink` over `fills`; a colour that fails contrast falls back to bold ink. */
export declare function resolveLook(emphasis: DeckEmphasis | undefined, ink: string, fills: readonly string[], theme: DeckThemeSpec, large: boolean): RunLook;
/** Runs keyed by the plain text a reader sees (what the layouts were given). */
export type RunsByText = Map<string, DeckRun[]>;
export declare function collectRuns(texts: ReadonlyArray<string | DeckRun[] | undefined>, into?: RunsByText): RunsByText;
/**
 * Sets every paragraph whose text was written as runs again, with each run
 * styled. A paragraph that grows past its box adds an overflow finding.
 */
export declare function applyRuns(o: {
    m: Measurer;
    elements: SceneElement[];
    background: string;
    theme: DeckThemeSpec;
    runs: RunsByText;
    findings: LayoutFinding[];
    slideId: string;
}): void;
//# sourceMappingURL=emphasis.d.ts.map