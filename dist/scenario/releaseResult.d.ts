export interface ReleaseExample {
    id: string;
    from: string;
    subject: string;
    text: string;
    /** Why this one is worth looking at. */
    why: string;
}
export interface ReleaseResult {
    ok: boolean;
    /** One line that says how it went. */
    headline: string;
    numbers: Record<string, number>;
    /** The cases worth talking about, the most costly first. */
    examples: ReleaseExample[];
}
/** The result as it was printed, or undefined when it is not one. */
export declare function releaseResult(value: unknown): ReleaseResult | undefined;
//# sourceMappingURL=releaseResult.d.ts.map