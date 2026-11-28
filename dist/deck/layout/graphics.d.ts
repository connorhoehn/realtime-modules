import { type Frame, type PathElement, type SceneElement } from './scene';
import { type DeckThemeColors } from './themes';
export type DeckGraphicCategory = 'shape' | 'pattern' | 'divider' | 'badge' | 'arrow' | 'illustration';
export declare const GRAPHIC_CATEGORIES: readonly DeckGraphicCategory[];
/** Theme colour roles a graphic part is painted in (see `graphicTones`). */
export type GraphicTone = 'accent' | 'soft' | 'deep' | 'ink' | 'surface' | 'accentInk';
export declare const GRAPHICS: {
    readonly blob: {
        readonly label: "Blob";
        readonly category: "shape";
        readonly keywords: readonly ["organic", "soft", "playful"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: "M62 6C82 10 96 30 92 52C88 76 70 94 46 92C22 90 6 72 8 48C10 24 38 2 62 6Z";
            readonly tone: "soft";
        }];
    };
    readonly 'blob-pair': {
        readonly label: "Blob pair";
        readonly category: "shape";
        readonly keywords: readonly ["organic", "layered", "playful"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: "M54 4C76 4 98 22 94 46C90 68 96 86 72 94C50 100 30 90 16 74C2 58 4 34 18 20C28 10 40 4 54 4Z";
            readonly tone: "soft";
        }, {
            readonly d: "M70 30C84 34 90 50 84 64C78 78 62 82 50 74C38 66 40 48 48 38C54 30 62 28 70 30Z";
            readonly tone: "accent";
            readonly opacity: 0.5;
        }];
    };
    readonly wave: {
        readonly label: "Wave";
        readonly category: "shape";
        readonly keywords: readonly ["flow", "band", "footer"];
        readonly box: readonly [100, 30];
        readonly parts: readonly [{
            readonly d: "M0 14C16 4 34 4 50 14C66 24 84 24 100 14V30H0Z";
            readonly tone: "soft";
        }];
    };
    readonly waves: {
        readonly label: "Layered waves";
        readonly category: "shape";
        readonly keywords: readonly ["flow", "band", "depth"];
        readonly box: readonly [100, 30];
        readonly parts: readonly [{
            readonly d: "M0 10C18 2 32 2 50 10C68 18 82 18 100 8V30H0Z";
            readonly tone: "soft";
        }, {
            readonly d: "M0 18C20 10 36 12 54 20C70 27 86 26 100 18V30H0Z";
            readonly tone: "accent";
            readonly opacity: 0.45;
        }];
    };
    readonly 'corner-rings': {
        readonly label: "Corner rings";
        readonly category: "shape";
        readonly keywords: readonly ["ornament", "corner", "circles"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "accent";
            readonly stroke: 2.5;
        }, {
            readonly d: string;
            readonly tone: "accent";
            readonly stroke: 1.5;
            readonly opacity: 0.6;
        }, {
            readonly d: string;
            readonly tone: "accent";
            readonly stroke: 1;
            readonly opacity: 0.35;
        }];
    };
    readonly 'corner-arcs': {
        readonly label: "Corner arcs";
        readonly category: "shape";
        readonly keywords: readonly ["ornament", "corner", "quarter"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: "M100 0V60A60 60 0 0 1 40 0Z";
            readonly tone: "soft";
        }, {
            readonly d: "M20 0A80 80 0 0 0 100 80";
            readonly tone: "accent";
            readonly stroke: 2;
        }];
    };
    readonly 'corner-bracket': {
        readonly label: "Corner bracket";
        readonly category: "shape";
        readonly keywords: readonly ["ornament", "editorial", "frame"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: "M40 14H86V60";
            readonly tone: "accent";
            readonly stroke: 2.5;
        }, {
            readonly d: "M70 24h6v6h-6Z";
            readonly tone: "accent";
        }];
    };
    readonly 'half-circle': {
        readonly label: "Half circle";
        readonly category: "shape";
        readonly keywords: readonly ["geometric", "sun", "arch"];
        readonly box: readonly [100, 50];
        readonly parts: readonly [{
            readonly d: "M0 50A50 50 0 0 1 100 50Z";
            readonly tone: "soft";
        }];
    };
    readonly squiggle: {
        readonly label: "Squiggle";
        readonly category: "shape";
        readonly keywords: readonly ["playful", "line", "energy"];
        readonly box: readonly [100, 40];
        readonly parts: readonly [{
            readonly d: "M4 20C12 6 20 6 28 20S44 34 52 20S68 6 76 20S92 34 96 20";
            readonly tone: "accent";
            readonly stroke: 3;
        }];
    };
    readonly confetti: {
        readonly label: "Confetti";
        readonly category: "shape";
        readonly keywords: readonly ["celebrate", "playful", "launch"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "accent";
        }, {
            readonly d: "M66 6l14 6-10 10Z";
            readonly tone: "deep";
        }, {
            readonly d: "M38 38h12v12H38Z";
            readonly tone: "soft";
        }, {
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: "M18 68l16 3-6 12Z";
            readonly tone: "accent";
        }, {
            readonly d: "M58 76h16v6H58Z";
            readonly tone: "deep";
        }, {
            readonly d: string;
            readonly tone: "deep";
        }, {
            readonly d: "M82 84l10 8-12 4Z";
            readonly tone: "accent";
        }, {
            readonly d: string;
            readonly tone: "soft";
        }];
    };
    readonly dots: {
        readonly label: "Dot grid";
        readonly category: "pattern";
        readonly keywords: readonly ["texture", "grid", "halftone"];
        readonly box: readonly [1, 1];
        readonly pattern: "dots";
    };
    readonly grid: {
        readonly label: "Line grid";
        readonly category: "pattern";
        readonly keywords: readonly ["texture", "blueprint", "graph paper"];
        readonly box: readonly [1, 1];
        readonly pattern: "grid";
    };
    readonly diagonals: {
        readonly label: "Diagonal lines";
        readonly category: "pattern";
        readonly keywords: readonly ["texture", "stripes", "hatch"];
        readonly box: readonly [1, 1];
        readonly pattern: "diagonals";
    };
    readonly 'divider-dot': {
        readonly label: "Divider with a dot";
        readonly category: "divider";
        readonly keywords: readonly ["rule", "separator"];
        readonly box: readonly [200, 12];
        readonly parts: readonly [{
            readonly d: "M0 6H88M112 6H200";
            readonly tone: "accent";
            readonly stroke: 1.5;
        }, {
            readonly d: string;
            readonly tone: "accent";
        }];
    };
    readonly 'divider-wave': {
        readonly label: "Wavy divider";
        readonly category: "divider";
        readonly keywords: readonly ["rule", "separator", "playful"];
        readonly box: readonly [200, 12];
        readonly parts: readonly [{
            readonly d: "M0 6C12 0 24 0 36 6S60 12 72 6S96 0 108 6S132 12 144 6S168 0 180 6S196 10 200 6";
            readonly tone: "accent";
            readonly stroke: 2;
        }];
    };
    readonly 'divider-dashes': {
        readonly label: "Dashed divider";
        readonly category: "divider";
        readonly keywords: readonly ["rule", "separator", "dashes"];
        readonly box: readonly [200, 12];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "accent";
            readonly stroke: 2.5;
        }];
    };
    readonly 'badge-pill': {
        readonly label: "Pill badge";
        readonly category: "badge";
        readonly keywords: readonly ["label", "chip", "status"];
        readonly box: readonly [100, 36];
        readonly parts: readonly [{
            readonly d: "M18 0H82A18 18 0 0 1 82 36H18A18 18 0 0 1 18 0Z";
            readonly tone: "soft";
        }];
    };
    readonly 'badge-seal': {
        readonly label: "Seal";
        readonly category: "badge";
        readonly keywords: readonly ["award", "quality", "stamp", "new"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "accent";
        }, {
            readonly d: string;
            readonly tone: "accentInk";
            readonly stroke: 2;
            readonly opacity: 0.8;
        }];
    };
    readonly 'badge-ribbon': {
        readonly label: "Ribbon banner";
        readonly category: "badge";
        readonly keywords: readonly ["banner", "label", "award"];
        readonly box: readonly [100, 40];
        readonly parts: readonly [{
            readonly d: "M0 4H100L90 20L100 36H0L10 20Z";
            readonly tone: "accent";
        }];
    };
    readonly tag: {
        readonly label: "Tag";
        readonly category: "badge";
        readonly keywords: readonly ["price", "label", "category"];
        readonly box: readonly [100, 50];
        readonly parts: readonly [{
            readonly d: "M6 4H70L94 25L70 46H6Z";
            readonly tone: "soft";
        }, {
            readonly d: string;
            readonly tone: "accent";
        }];
    };
    readonly 'arrow-straight': {
        readonly label: "Straight arrow";
        readonly category: "arrow";
        readonly keywords: readonly ["next", "direction", "flow"];
        readonly box: readonly [100, 40];
        readonly parts: readonly [{
            readonly d: "M4 20H90M76 8L92 20L76 32";
            readonly tone: "accent";
            readonly stroke: 3;
        }];
    };
    readonly 'arrow-curved': {
        readonly label: "Curved arrow";
        readonly category: "arrow";
        readonly keywords: readonly ["callout", "pointer", "flow"];
        readonly box: readonly [100, 70];
        readonly parts: readonly [{
            readonly d: "M8 62C22 18 62 10 88 40M74 38L89 42L90 27";
            readonly tone: "accent";
            readonly stroke: 3;
        }];
    };
    readonly 'arrow-loop': {
        readonly label: "Loop arrow";
        readonly category: "arrow";
        readonly keywords: readonly ["cycle", "iterate", "feedback"];
        readonly box: readonly [100, 70];
        readonly parts: readonly [{
            readonly d: "M6 56C30 56 40 46 44 30C48 12 70 10 72 28C74 44 56 48 50 36C44 22 64 10 94 20M82 10L95 20L84 31";
            readonly tone: "accent";
            readonly stroke: 3;
        }];
    };
    readonly 'connector-elbow': {
        readonly label: "Elbow connector";
        readonly category: "arrow";
        readonly keywords: readonly ["link", "connector", "flow"];
        readonly box: readonly [100, 60];
        readonly parts: readonly [{
            readonly d: "M10 10H50V50H86M76 40L88 50L76 60";
            readonly tone: "accent";
            readonly stroke: 2.5;
        }, {
            readonly d: string;
            readonly tone: "accent";
        }];
    };
    readonly growth: {
        readonly label: "Growth";
        readonly category: "illustration";
        readonly keywords: readonly ["revenue", "chart", "up", "results"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: "M18 68h12v16H18ZM36 56h12v28H36ZM54 44h12v40H54Z";
            readonly tone: "deep";
        }, {
            readonly d: "M72 30h12v54H72Z";
            readonly tone: "accent";
        }, {
            readonly d: "M16 54L38 38L54 44L80 18M68 18H80V30";
            readonly tone: "ink";
            readonly stroke: 3;
        }];
    };
    readonly team: {
        readonly label: "Team";
        readonly category: "illustration";
        readonly keywords: readonly ["people", "group", "collaboration"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: `${string}M12 80C12 68 19 62 27 62C35 62 42 68 42 80Z${string}M58 80C58 68 65 62 73 62C81 62 88 68 88 80Z`;
            readonly tone: "deep";
        }, {
            readonly d: `${string}M30 82C30 64 40 56 50 56C60 56 70 64 70 82Z`;
            readonly tone: "accent";
        }];
    };
    readonly security: {
        readonly label: "Security";
        readonly category: "illustration";
        readonly keywords: readonly ["shield", "trust", "compliance", "safe"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: "M50 12L80 24V46C80 66 68 80 50 88C32 80 20 66 20 46V24Z";
            readonly tone: "accent";
        }, {
            readonly d: "M36 50L46 60L66 38";
            readonly tone: "accentInk";
            readonly stroke: 5;
        }];
    };
    readonly timeline: {
        readonly label: "Timeline";
        readonly category: "illustration";
        readonly keywords: readonly ["roadmap", "schedule", "milestones"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: "M14 66H86";
            readonly tone: "ink";
            readonly stroke: 4;
        }, {
            readonly d: "M26 66V30M50 66V22M74 66V36";
            readonly tone: "deep";
            readonly stroke: 3;
        }, {
            readonly d: "M26 30h18l-5 6 5 6H26ZM50 22h18l-5 6 5 6H50ZM74 36h14l-4 5 4 5H74Z";
            readonly tone: "accent";
        }, {
            readonly d: string;
            readonly tone: "deep";
        }, {
            readonly d: string;
            readonly tone: "accent";
        }];
    };
    readonly target: {
        readonly label: "Target";
        readonly category: "illustration";
        readonly keywords: readonly ["goal", "aim", "objective", "focus"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: string;
            readonly tone: "accent";
        }, {
            readonly d: string;
            readonly tone: "surface";
        }, {
            readonly d: string;
            readonly tone: "deep";
        }, {
            readonly d: "M50 50L86 14M76 12L86 14L88 24";
            readonly tone: "ink";
            readonly stroke: 3.5;
        }];
    };
    readonly rocket: {
        readonly label: "Rocket";
        readonly category: "illustration";
        readonly keywords: readonly ["launch", "startup", "speed", "growth"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: "M42 68C42 78 50 90 50 90C50 90 58 78 58 68Z";
            readonly tone: "deep";
        }, {
            readonly d: "M36 50L22 70L36 66ZM64 50L78 70L64 66Z";
            readonly tone: "deep";
        }, {
            readonly d: "M50 10C64 22 68 40 65 66H35C32 40 36 22 50 10Z";
            readonly tone: "accent";
        }, {
            readonly d: string;
            readonly tone: "surface";
        }];
    };
    readonly idea: {
        readonly label: "Idea";
        readonly category: "illustration";
        readonly keywords: readonly ["lightbulb", "insight", "innovation"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: "M50 14C35 14 25 25 25 39C25 50 32 56 37 63V70H63V63C68 56 75 50 75 39C75 25 65 14 50 14Z";
            readonly tone: "accent";
        }, {
            readonly d: "M38 74h24v6H38ZM42 83h16v5H42Z";
            readonly tone: "deep";
        }, {
            readonly d: "M43 40C43 34 47 30 52 30";
            readonly tone: "accentInk";
            readonly stroke: 3;
            readonly opacity: 0.8;
        }];
    };
    readonly globe: {
        readonly label: "Globe";
        readonly category: "illustration";
        readonly keywords: readonly ["world", "global", "international", "network"];
        readonly box: readonly [100, 100];
        readonly parts: readonly [{
            readonly d: string;
            readonly tone: "soft";
        }, {
            readonly d: string;
            readonly tone: "accent";
        }, {
            readonly d: `${string}M14 50H86M20 32H80M20 68H80M50 14V86`;
            readonly tone: "accentInk";
            readonly stroke: 2;
            readonly opacity: 0.85;
        }];
    };
};
export type DeckGraphicName = keyof typeof GRAPHICS;
export declare const GRAPHIC_NAMES: DeckGraphicName[];
export declare const isGraphicName: (name: unknown) => name is DeckGraphicName;
/** Every graphic with a label, a category and search keywords, like `ICON_CATALOGUE`. */
export declare const GRAPHICS_CATALOGUE: ReadonlyArray<{
    name: DeckGraphicName;
    label: string;
    category: DeckGraphicCategory;
    keywords: readonly string[];
}>;
/**
 * The theme colours a graphic is tinted with, for a graphic sitting on `on`.
 * On a dark field the accent may not read, so tones move toward white.
 */
export declare function graphicTones(c: DeckThemeColors, on: string): Record<GraphicTone, string>;
export interface GraphicOptions {
    /** The colour the graphic sits on (sets the tones); default the theme background. */
    on?: string;
    /** Multiplies every part's opacity (decorations behind content use well under 1). */
    opacity?: number;
    /** `contain` keeps the aspect ratio centred in the frame (default); `stretch` fills it. */
    fit?: 'contain' | 'stretch';
    /** Pattern spacing in points (default 18). */
    step?: number;
}
/** The path elements of `name` placed in `frame`, tinted from `colors`. */
export declare function graphicElements(name: DeckGraphicName, frame: Frame, colors: DeckThemeColors, o?: GraphicOptions): PathElement[];
export interface GraphicSvgOptions {
    /** The colour the graphic sits on (sets the tones, and the backdrop when `background` is true); default `colors.background`. */
    on?: string;
    /** Paint a rect in `on` behind the graphic (default false: transparent). */
    background?: boolean;
    /** Pattern spacing in authoring units (default 18). */
    step?: number;
}
/**
 * A small standalone SVG of `name`, tinted from `colors`, for picker tiles and
 * thumbnails. The string is `<svg xmlns=... viewBox="0 0 W H">...</svg>` in the
 * graphic's authoring box (patterns tile that box), with no width or height, so
 * it scales to whatever box the host gives it. Only the four colours the tones
 * use are read. Browser-safe; the output is the same parts `graphicElements` paints.
 */
export declare function graphicSvg(name: DeckGraphicName, colors: Pick<DeckThemeColors, 'background' | 'text' | 'accent' | 'accentInk'>, o?: GraphicSvgOptions): string;
export type DecorationPlacement = 'corner' | 'background' | 'title';
/** Where a graphic goes when the slide names it without a placement. */
export declare function defaultPlacement(name: DeckGraphicName): DecorationPlacement;
/** Corner shapes drawn bleeding off the slide's top-right edge; every other corner graphic stays inside the stage. */
export declare const CORNER_BLEEDS: ReadonlySet<DeckGraphicName>;
/** The decoration a slide gets: its own, none, or its style's motif for its kind of slide. */
export declare function decorationOf(slide: {
    layout: string;
    decoration?: {
        graphic: DeckGraphicName;
        placement?: DecorationPlacement;
    } | 'none';
}, motif: {
    cover: {
        graphic: DeckGraphicName;
        placement: DecorationPlacement;
    } | 'none';
    content: {
        graphic: DeckGraphicName;
        placement: DecorationPlacement;
    } | 'none';
}): {
    graphic: DeckGraphicName;
    placement: DecorationPlacement;
} | null;
/**
 * Puts the decoration's paths into a laid-out slide, behind everything but a
 * full-bleed field or photograph. `title` placement needs room right of the
 * title's longest line and is skipped (returns false) when there is none.
 */
export declare function placeDecoration(o: {
    elements: SceneElement[];
    background: string;
    colors: DeckThemeColors;
    margin: number;
    decoration: {
        graphic: DeckGraphicName;
        placement: DecorationPlacement;
    };
}): boolean;
//# sourceMappingURL=graphics.d.ts.map