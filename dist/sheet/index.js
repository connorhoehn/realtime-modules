"use strict";
// realtime-modules/src/sheet/index.ts
//
// The shared sheet: a spreadsheet kept in a Y.Doc. No React and no socket, so
// a server, an agent's tools and a browser all use the same model. The hook is
// `./sheet/client`.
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
exports.valueText = exports.isSheetError = exports.sheetToCsv = exports.sheetFromCsv = exports.viewRows = exports.EMPTY_VIEW = exports.evaluate = exports.editedSheets = exports.seedSheet = exports.openSheet = exports.EMPTY_SNAPSHOT = exports.DEFAULT_SHEET_NAME = void 0;
__exportStar(require("./types"), exports);
var stored_1 = require("./stored");
Object.defineProperty(exports, "DEFAULT_SHEET_NAME", { enumerable: true, get: function () { return stored_1.DEFAULT_SHEET_NAME; } });
var document_1 = require("./document");
Object.defineProperty(exports, "EMPTY_SNAPSHOT", { enumerable: true, get: function () { return document_1.EMPTY_SNAPSHOT; } });
Object.defineProperty(exports, "openSheet", { enumerable: true, get: function () { return document_1.openSheet; } });
var seed_1 = require("./seed");
Object.defineProperty(exports, "seedSheet", { enumerable: true, get: function () { return seed_1.seedSheet; } });
var edited_1 = require("./edited");
Object.defineProperty(exports, "editedSheets", { enumerable: true, get: function () { return edited_1.editedSheets; } });
var calc_1 = require("./calc");
Object.defineProperty(exports, "evaluate", { enumerable: true, get: function () { return calc_1.evaluate; } });
var view_1 = require("./view");
Object.defineProperty(exports, "EMPTY_VIEW", { enumerable: true, get: function () { return view_1.EMPTY_VIEW; } });
Object.defineProperty(exports, "viewRows", { enumerable: true, get: function () { return view_1.viewRows; } });
var csv_1 = require("./csv");
Object.defineProperty(exports, "sheetFromCsv", { enumerable: true, get: function () { return csv_1.sheetFromCsv; } });
Object.defineProperty(exports, "sheetToCsv", { enumerable: true, get: function () { return csv_1.sheetToCsv; } });
var values_1 = require("./values");
Object.defineProperty(exports, "isSheetError", { enumerable: true, get: function () { return values_1.isSheetError; } });
Object.defineProperty(exports, "valueText", { enumerable: true, get: function () { return values_1.valueText; } });
//# sourceMappingURL=index.js.map