// realtime-modules/src/sheet/edited.ts

import type * as Y from 'yjs';

/**
 * The names of the sheets somebody changed in this transaction, for a server
 * that writes down who worked on what (`collabDocs({ onDocumentEdited })`).
 *
 * A sheet that arrives whole was filled from its file by whoever opened it
 * first (`seedSheet`), so that is not their edit and it is left out.
 */
export function editedSheets({ doc, changed }: Y.Transaction): string[] {
    const names: string[] = [];
    // Read as it is: `getMap` would turn a part of the document that is not a sheet into one.
    for (const [name, root] of doc.share) {
        const keys = changed.get(root as Y.AbstractType<any>);
        if (!keys?.size || keys.has(null)) continue;
        const kept = [...root._map].filter(([, item]) => !item.deleted).map(([key]) => key);
        if (!kept.length || kept.some((key) => !keys.has(key))) names.push(name);
    }
    return names;
}
