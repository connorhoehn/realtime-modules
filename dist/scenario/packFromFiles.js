"use strict";
// Puts a pack folder together. The server, the film kit and whatever drafts a
// pack all come through here, so they agree on what is in which file.
Object.defineProperty(exports, "__esModule", { value: true });
exports.packFromFiles = packFromFiles;
const packFiles_1 = require("./packFiles");
const schema_1 = require("./schema");
const validatePack_1 = require("./validatePack");
/**
 * A pack from the text of its files by path inside the folder (`"cast.json"`).
 * The answer is `validatePack`'s, with each path naming the file first:
 * `"events.json [2].when.at"`. Files that are not part of the pack are passed
 * over, so a caller may hand in every text file it finds.
 */
function packFromFiles(files) {
    const problems = [];
    /** The value in a file, or undefined with the reason reported. */
    const read = (file, needed) => {
        const raw = Object.hasOwn(files, file) ? files[file] : undefined;
        if (raw === undefined) {
            if (needed)
                problems.push({ path: file, message: 'is missing from the pack\'s folder' });
            return undefined;
        }
        // A byte order mark and Windows line ends come from the machine that saved the file, not from its writer.
        const content = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
        if (!file.endsWith('.json'))
            return content;
        try {
            return JSON.parse(content);
        }
        catch (error) {
            problems.push({ path: file, message: `is not valid JSON: ${error instanceof Error ? error.message : String(error)}` });
            return undefined;
        }
    };
    const main = read(packFiles_1.PACK_FILE, true);
    if (main !== undefined && !(0, schema_1.isRecord)(main))
        problems.push({ path: packFiles_1.PACK_FILE, message: 'must be an object' });
    const pack = (0, schema_1.isRecord)(main) ? { ...main } : {};
    const parts = {};
    const panelOnly = {};
    for (const { file, part, optional } of packFiles_1.PART_FILES) {
        const [key, inner] = part.split('.');
        if (Object.hasOwn(pack, key))
            problems.push({ path: `${packFiles_1.PACK_FILE} ${key}`, message: `belongs in ${file}` });
        delete pack[key];
        const value = read(file, !optional);
        if (value === undefined && optional)
            continue;
        if (inner !== undefined)
            panelOnly[inner] = value;
        else if (value !== undefined)
            parts[key] = value;
    }
    Object.assign(pack, parts, { panelOnly });
    // A file that is missing or cannot be read has its message already; what the pack lacks because of it is no second problem.
    const unread = problems.map((problem) => problem.path);
    problems.push(...(0, validatePack_1.findProblems)(pack, inFolder).filter(({ path }) => !unread.includes(path.split(' ')[0])));
    return problems.length > 0 ? { ok: false, problems } : { ok: true, pack: pack };
}
/** `"events[2].when.at"` as `"events.json [2].when.at"`. */
function inFolder(path) {
    const own = packFiles_1.PART_FILES.find(({ part }) => path === part || path.startsWith(`${part}.`) || path.startsWith(`${part}[`));
    const inner = own ? path.slice(own.part.length).replace(/^\./, '') : path;
    return `${own?.file ?? packFiles_1.PACK_FILE} ${inner}`.trim();
}
//# sourceMappingURL=packFromFiles.js.map