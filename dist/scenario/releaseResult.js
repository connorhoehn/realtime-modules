"use strict";
// What a pack's check script found when it tried a release. The script prints
// it as JSON, so it comes from outside and is read here field by field.
Object.defineProperty(exports, "__esModule", { value: true });
exports.releaseResult = releaseResult;
const schema_1 = require("./schema");
/** The result as it was printed, or undefined when it is not one. */
function releaseResult(value) {
    if (!(0, schema_1.isRecord)(value))
        return undefined;
    const { ok, headline, numbers, examples } = value;
    if (typeof ok !== 'boolean' || typeof headline !== 'string' || !(0, schema_1.isRecord)(numbers) || !Array.isArray(examples))
        return undefined;
    if (!Object.values(numbers).every((number) => typeof number === 'number' && Number.isFinite(number)))
        return undefined;
    const read = examples.map(releaseExample);
    if (read.some((example) => example === undefined))
        return undefined;
    return { ok, headline, numbers: { ...numbers }, examples: read };
}
function releaseExample(value) {
    if (!(0, schema_1.isRecord)(value))
        return undefined;
    const { id, from, subject, text, why } = value;
    const all = [id, from, subject, text, why];
    return all.every((part) => typeof part === 'string') ? { id, from, subject, text, why } : undefined;
}
//# sourceMappingURL=releaseResult.js.map