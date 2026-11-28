export type PathCommand = {
    op: 'M';
    x: number;
    y: number;
} | {
    op: 'L';
    x: number;
    y: number;
} | {
    op: 'C';
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    x: number;
    y: number;
} | {
    op: 'Z';
};
/** Parses SVG path data into absolute move / line / cubic / close commands. */
export declare function parsePath(d: string): PathCommand[];
/** Commands scaled by `s` and moved by (`dx`, `dy`), rounded to 0.001 pt. */
export declare function transformPath(cmds: readonly PathCommand[], s: number, dx: number, dy: number, sy?: number): PathCommand[];
/** Commands as SVG path data. */
export declare function pathData(cmds: readonly PathCommand[]): string;
//# sourceMappingURL=path.d.ts.map