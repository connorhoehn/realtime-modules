import type { Measurer } from './metrics';
import type { FontPair, FontStyle, Frame, LayoutFinding, RunLook, TextElement, TextRole, TextRun } from './scene';
/** Tolerance for "fits": a box that is exactly full fits. */
export declare const EPSILON = 0.000001;
/** Rounds to 0.01 pt (and turns -0 into 0) so scenes are stable and readable. */
export declare const r2: (v: number) => number;
/** Collapses runs of whitespace: both forms of a paragraph carry exactly this text. */
export declare function normalizeText(text: string): string;
/** Greedy wrap on spaces; a word wider than the line is broken between characters. */
export declare function wrapLine(width: (s: string) => number, text: string, maxWidth: number): string[];
export interface TextSpec {
    frame: Frame;
    role: TextRole;
    font: FontPair;
    style?: FontStyle;
    size: number;
    color: string;
    lineHeight: number;
    letterSpacing?: number;
    align?: 'left' | 'center';
    /** Space between paragraphs. */
    gap?: number;
    paragraphs: Array<{
        text: string;
        bullet?: boolean;
        link?: string;
        runs?: TextRun[];
    }>;
}
/**
 * Runs joined with whitespace collapsed exactly as `normalizeText` collapses
 * it, as one look per character; adjacent characters in the same look merge.
 */
export declare function normalizeRuns(runs: readonly TextRun[]): {
    text: string;
    looks: RunLook[];
};
/**
 * Sets paragraphs in a box. The first baseline centres the font's ascent plus
 * descent in the line pitch; every next line is one pitch lower.
 */
export declare function setText(m: Measurer, spec: TextSpec): TextElement;
export declare function lineCount(t: TextElement): number;
export interface FitContext {
    m: Measurer;
    findings: LayoutFinding[];
    slideId: string;
}
/**
 * The title rule: try each step on one line; if none fits, wrap at the last
 * step. More than `titleMaxLines` lines, or taller than the region, is an
 * overflow finding; the text is kept whole, never cut.
 */
export declare function fitTitle(ctx: FitContext, base: Omit<TextSpec, 'size' | 'lineHeight' | 'paragraphs'>, text: string, steps: readonly number[]): TextElement;
/**
 * The body rule: text keeps its size and wraps; running past the region is an
 * overflow finding naming the first paragraph that crosses.
 */
export declare function fitBody(ctx: FitContext, region: string, spec: TextSpec, noun?: string): TextElement;
export declare function reportOverflow(ctx: FitContext, region: string, box: TextElement, noun?: string): void;
/** A one-line label positioned by its baseline and anchor; used for chart text. */
export declare function label(m: Measurer, o: {
    text: string;
    x: number;
    baselineY: number;
    anchor: 'start' | 'middle' | 'end';
    font: FontPair;
    size: number;
    color: string;
}): TextElement;
//# sourceMappingURL=text.d.ts.map