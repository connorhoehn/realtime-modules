"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeText = exports.wrapLine = exports.CAPACITY_SAMPLE = exports.slideCapacity = exports.niceAxis = exports.sceneFaces = exports.layoutDeck = exports.CONTRAST_STEP = exports.normalizeHex = exports.adjustForContrast = exports.deckThemeFromTokens = exports.MAX_CORNER_RADIUS = exports.MAX_RULE_WEIGHT = exports.TYPE_SIZE_BOUNDS = exports.MAX_SERIES_COLORS = exports.MIN_SERIES_COLORS = exports.THEME_ID_PATTERN = exports.assertDeckTheme = exports.validateDeckTheme = exports.HEX_COLOR = exports.CONTRAST_PAIRS = exports.requiredContrast = exports.contrastRatio = exports.relativeLuminance = exports.titleSteps = exports.builtinTheme = exports.PLAIN_THEME = exports.ENGINEERING_THEME = exports.PRODUCT_THEME = exports.BUILTIN_THEMES = exports.mixHex = exports.themeSpecOf = exports.layoutThemeOf = exports.layoutTheme = exports.FONT_PAIRS = exports.GEOMETRY = exports.RULES = void 0;
// `./deck/layout`: the scene model and layoutDeck. Browser-safe: no Node
// builtins, no font files; metrics come from the caller.
__exportStar(require("./scene"), exports);
__exportStar(require("./metrics"), exports);
var rules_1 = require("./rules");
Object.defineProperty(exports, "RULES", { enumerable: true, get: function () { return rules_1.RULES; } });
Object.defineProperty(exports, "GEOMETRY", { enumerable: true, get: function () { return rules_1.GEOMETRY; } });
Object.defineProperty(exports, "FONT_PAIRS", { enumerable: true, get: function () { return rules_1.FONT_PAIRS; } });
Object.defineProperty(exports, "layoutTheme", { enumerable: true, get: function () { return rules_1.layoutTheme; } });
Object.defineProperty(exports, "layoutThemeOf", { enumerable: true, get: function () { return rules_1.layoutThemeOf; } });
Object.defineProperty(exports, "themeSpecOf", { enumerable: true, get: function () { return rules_1.themeSpecOf; } });
Object.defineProperty(exports, "mixHex", { enumerable: true, get: function () { return rules_1.mixHex; } });
var themes_1 = require("./themes");
Object.defineProperty(exports, "BUILTIN_THEMES", { enumerable: true, get: function () { return themes_1.BUILTIN_THEMES; } });
Object.defineProperty(exports, "PRODUCT_THEME", { enumerable: true, get: function () { return themes_1.PRODUCT_THEME; } });
Object.defineProperty(exports, "ENGINEERING_THEME", { enumerable: true, get: function () { return themes_1.ENGINEERING_THEME; } });
Object.defineProperty(exports, "PLAIN_THEME", { enumerable: true, get: function () { return themes_1.PLAIN_THEME; } });
Object.defineProperty(exports, "builtinTheme", { enumerable: true, get: function () { return themes_1.builtinTheme; } });
Object.defineProperty(exports, "titleSteps", { enumerable: true, get: function () { return themes_1.titleSteps; } });
Object.defineProperty(exports, "relativeLuminance", { enumerable: true, get: function () { return themes_1.relativeLuminance; } });
Object.defineProperty(exports, "contrastRatio", { enumerable: true, get: function () { return themes_1.contrastRatio; } });
Object.defineProperty(exports, "requiredContrast", { enumerable: true, get: function () { return themes_1.requiredContrast; } });
Object.defineProperty(exports, "CONTRAST_PAIRS", { enumerable: true, get: function () { return themes_1.CONTRAST_PAIRS; } });
Object.defineProperty(exports, "HEX_COLOR", { enumerable: true, get: function () { return themes_1.HEX_COLOR; } });
Object.defineProperty(exports, "validateDeckTheme", { enumerable: true, get: function () { return themes_1.validateDeckTheme; } });
Object.defineProperty(exports, "assertDeckTheme", { enumerable: true, get: function () { return themes_1.assertDeckTheme; } });
Object.defineProperty(exports, "THEME_ID_PATTERN", { enumerable: true, get: function () { return themes_1.THEME_ID_PATTERN; } });
Object.defineProperty(exports, "MIN_SERIES_COLORS", { enumerable: true, get: function () { return themes_1.MIN_SERIES_COLORS; } });
Object.defineProperty(exports, "MAX_SERIES_COLORS", { enumerable: true, get: function () { return themes_1.MAX_SERIES_COLORS; } });
Object.defineProperty(exports, "TYPE_SIZE_BOUNDS", { enumerable: true, get: function () { return themes_1.TYPE_SIZE_BOUNDS; } });
Object.defineProperty(exports, "MAX_RULE_WEIGHT", { enumerable: true, get: function () { return themes_1.MAX_RULE_WEIGHT; } });
Object.defineProperty(exports, "MAX_CORNER_RADIUS", { enumerable: true, get: function () { return themes_1.MAX_CORNER_RADIUS; } });
Object.defineProperty(exports, "deckThemeFromTokens", { enumerable: true, get: function () { return themes_1.deckThemeFromTokens; } });
Object.defineProperty(exports, "adjustForContrast", { enumerable: true, get: function () { return themes_1.adjustForContrast; } });
Object.defineProperty(exports, "normalizeHex", { enumerable: true, get: function () { return themes_1.normalizeHex; } });
Object.defineProperty(exports, "CONTRAST_STEP", { enumerable: true, get: function () { return themes_1.CONTRAST_STEP; } });
var layoutDeck_1 = require("./layoutDeck");
Object.defineProperty(exports, "layoutDeck", { enumerable: true, get: function () { return layoutDeck_1.layoutDeck; } });
Object.defineProperty(exports, "sceneFaces", { enumerable: true, get: function () { return layoutDeck_1.sceneFaces; } });
var chart_1 = require("./chart");
Object.defineProperty(exports, "niceAxis", { enumerable: true, get: function () { return chart_1.niceAxis; } });
var capacity_1 = require("./capacity");
Object.defineProperty(exports, "slideCapacity", { enumerable: true, get: function () { return capacity_1.slideCapacity; } });
Object.defineProperty(exports, "CAPACITY_SAMPLE", { enumerable: true, get: function () { return capacity_1.CAPACITY_SAMPLE; } });
var text_1 = require("./text");
Object.defineProperty(exports, "wrapLine", { enumerable: true, get: function () { return text_1.wrapLine; } });
Object.defineProperty(exports, "normalizeText", { enumerable: true, get: function () { return text_1.normalizeText; } });
//# sourceMappingURL=index.js.map