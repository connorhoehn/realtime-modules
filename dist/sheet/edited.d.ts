import type * as Y from 'yjs';
/**
 * The names of the sheets somebody changed in this transaction, for a server
 * that writes down who worked on what (`collabDocs({ onDocumentEdited })`).
 *
 * A sheet that arrives whole was filled from its file by whoever opened it
 * first (`seedSheet`), so that is not their edit and it is left out.
 */
export declare function editedSheets({ doc, changed }: Y.Transaction): string[];
//# sourceMappingURL=edited.d.ts.map