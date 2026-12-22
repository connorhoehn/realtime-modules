// realtime-modules/src/sheet/index.ts
//
// The shared sheet: a spreadsheet kept in a Y.Doc. No React and no socket, so
// a server, an agent's tools and a browser all use the same model. The hook is
// `./sheet/client`.

export * from './types';
export { DEFAULT_SHEET_NAME } from './stored';
export { EMPTY_SNAPSHOT, openSheet } from './document';
export type { Sheet } from './document';
export { seedSheet } from './seed';
export { editedSheets } from './edited';
export { evaluate } from './calc';
export { EMPTY_VIEW, viewRows } from './view';
export { sheetFromCsv, sheetToCsv } from './csv';
export { isSheetError, valueText } from './values';
