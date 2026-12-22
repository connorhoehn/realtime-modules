"use strict";
// A scenario pack: everything one simulated round needs, as data. A brief, a
// cast, files, facts the cast can tell, and events that happen on a clock. The
// engine plays any pack and knows nothing about what the round is for, so a
// rehearsal of a steering meeting, a customer call and an incident drill are
// three packs, not three programs.
//
// On disk a pack is a folder, and `packFromFiles` puts it together. These are the
// types. `packSchema.ts` holds the rules for each field, and the compiler
// refuses a field that is in one file and not in the other.
Object.defineProperty(exports, "__esModule", { value: true });
//# sourceMappingURL=ScenarioPack.js.map