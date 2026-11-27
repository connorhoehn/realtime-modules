"use strict";
// The scene model: what layout decides and every painter reads.
//
// A scene is one slide, fully positioned, on a 960 x 540 point stage (16:9 at
// PowerPoint's widescreen size, 13.333 x 7.5 in). Every number is in points
// (72 per inch) and is final: a painter converts units and draws, it never
// measures, wraps, shrinks or moves anything. Painters switch on element kind
// only; none of them knows what a slide layout is.
//
// This file is types and constants only, safe for any runtime.
Object.defineProperty(exports, "__esModule", { value: true });
exports.STAGE_HEIGHT = exports.STAGE_WIDTH = void 0;
/** Stage width in points (13.333 in). */
exports.STAGE_WIDTH = 960;
/** Stage height in points (7.5 in). */
exports.STAGE_HEIGHT = 540;
//# sourceMappingURL=scene.js.map