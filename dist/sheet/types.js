"use strict";
// realtime-modules/src/sheet/types.ts
//
// The shapes a shared sheet is made of. Rows and columns have stable ids and
// nothing addresses a cell by position, so sorting, inserting and two people
// editing never move a value under someone.
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHEET_COLUMN_TYPES = exports.MAX_SHEET_COLUMNS = exports.MAX_SHEET_ROWS = void 0;
/** The most a sheet holds. An op that would pass a limit is refused, with a sentence saying so. */
exports.MAX_SHEET_ROWS = 5_000;
exports.MAX_SHEET_COLUMNS = 60;
exports.SHEET_COLUMN_TYPES = ['text', 'number', 'date', 'choice', 'check'];
//# sourceMappingURL=types.js.map