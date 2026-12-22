import * as Y from 'yjs';
import { type SheetSeed } from './types';
/**
 * Fills an empty sheet. Returns false, and changes nothing, when the sheet
 * already has something in it.
 *
 * Two servers, or two browsers that both open the document before it has
 * arrived, can seed at once. Each writes the very same update, because the
 * update's author is a number worked out from the content, so Yjs takes the
 * second for a copy of the first: no doubled rows, and an edit made on top of
 * one copy is not overwritten by the other.
 *
 * It is not an undo step: undoing your first edit cannot empty the sheet.
 */
export declare function seedSheet(ydoc: Y.Doc, seed: SheetSeed, name?: string): boolean;
//# sourceMappingURL=seed.d.ts.map