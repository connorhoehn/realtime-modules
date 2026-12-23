"use strict";
// A small JSON Schema builder and the checker that runs what it builds. The
// exported schema and `validatePack` are one object: an editor completes against
// it and the checker walks it, so a rule cannot be in one and not the other. The
// builder also ties each field to its TypeScript type: a field missing here, or
// one marked optional in only one place, does not compile.
//
// `description` says what a field is for and `title` says what a value must look
// like. Both are ordinary JSON Schema words, and both go into the messages.
Object.defineProperty(exports, "__esModule", { value: true });
exports.optional = optional;
exports.text = text;
exports.choice = choice;
exports.flag = flag;
exports.number = number;
exports.list = list;
exports.object = object;
exports.either = either;
exports.checkSchema = checkSchema;
exports.isRecord = isRecord;
const rule = (schema) => ({ schema, optional: false });
function optional({ schema }) {
    return { schema, optional: true };
}
/** Text that is not blank; with a `format`, text of that shape or length. */
function text(description, format) {
    return rule({ type: 'string', description, pattern: '\\S', ...format });
}
/** One of a few words, each with what it means. */
function choice(description, meanings) {
    const words = Object.keys(meanings);
    const title = words.map((word) => `"${word}" (${meanings[word]})`).join(', ');
    return rule({ type: 'string', description, title, enum: words });
}
function flag(description) {
    return rule({ type: 'boolean', description });
}
function number(description, bounds) {
    return rule({ type: 'number', description, ...bounds });
}
function list(description, item, limits = {}) {
    return rule({ type: 'array', description, items: item.schema, ...limits });
}
/**
 * An object with these fields and no others. `needs` names fields that one value
 * of a field makes necessary: `{ does: { say: ['who', 'text'] } }`.
 */
function object(description, fields, needs = {}) {
    const entries = Object.entries(fields);
    const conditions = Object.entries(needs).flatMap(([field, byValue]) => Object.entries(byValue)
        .filter(([, required]) => required.length > 0)
        .map(([value, required]) => ({
        if: { properties: { [field]: { const: value } }, required: [field] },
        then: { required },
    })));
    return rule({
        type: 'object',
        description,
        properties: Object.fromEntries(entries.map(([key, field]) => [key, field.schema])),
        required: entries.filter(([, field]) => !field.optional).map(([key]) => key),
        additionalProperties: false,
        ...(conditions.length > 0 ? { allOf: conditions } : {}),
    });
}
/** One of several objects, told apart by the fields they have. `title` shows them all. */
function either(description, title, ...variants) {
    return rule({ description, title, anyOf: variants.map(({ schema }) => schema) });
}
/** Every place `value` breaks `schema`, in the order a reader meets them. */
function checkSchema(schema, value, path = '') {
    if (schema.anyOf)
        return checkVariants(schema, schema.anyOf, value, path);
    if (typeOf(value) !== schema.type) {
        return [{ path, message: `must be ${NAMES[schema.type ?? 'object']}, and this is ${NAMES[typeOf(value)] ?? 'nothing'}` }];
    }
    if (Array.isArray(value))
        return checkList(schema, value, path);
    if (isRecord(value))
        return checkObject(schema, value, path);
    const message = typeof value === 'string' ? textProblem(schema, value) : typeof value === 'number' ? numberProblem(schema, value) : undefined;
    return message ? [{ path, message }] : [];
}
function isRecord(value) {
    return typeOf(value) === 'object';
}
const NAMES = {
    object: 'an object', array: 'a list', string: 'text in quotes', number: 'a number', boolean: 'true or false',
};
function typeOf(value) {
    if (value === null)
        return 'null';
    if (Array.isArray(value))
        return 'array';
    // NaN and Infinity have no form in JSON, so they count as nothing.
    if (typeof value === 'number' && !Number.isFinite(value))
        return 'null';
    return typeof value;
}
function textProblem(schema, value) {
    if (value.trim() === '')
        return 'is empty';
    if (schema.enum && !schema.enum.includes(value))
        return `"${value}" is not one of ${schema.title}`;
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value))
        return `"${value}" is not ${schema.title}`;
    if (schema.maxLength !== undefined && value.length > schema.maxLength)
        return `must be at most ${schema.maxLength} characters, and this is ${value.length}`;
    return undefined;
}
function numberProblem(schema, value) {
    if (schema.minimum !== undefined && value < schema.minimum)
        return `must be ${schema.minimum} or more, and this is ${value}`;
    if (schema.maximum !== undefined && value > schema.maximum)
        return `must be ${schema.maximum} or less, and this is ${value}`;
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
        return `must be more than ${schema.exclusiveMinimum}, and this is ${value}`;
    }
    return undefined;
}
function checkList(schema, value, path) {
    const problems = [];
    if (schema.minItems !== undefined && value.length < schema.minItems) {
        problems.push({ path, message: `needs at least ${schema.minItems === 1 ? 'one entry' : `${schema.minItems} entries`}: ${schema.description}` });
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
        problems.push({ path, message: `may have at most ${schema.maxItems} entries, and this has ${value.length}` });
    }
    value.forEach((item, index) => {
        const at = `${path}[${index}]`;
        if (schema.uniqueItems && value.indexOf(item) < index)
            problems.push({ path: at, message: `"${String(item)}" is in the list twice` });
        problems.push(...checkSchema(schema.items ?? {}, item, at));
    });
    return problems;
}
function checkObject(schema, value, path) {
    const properties = schema.properties ?? {};
    const at = (key) => (path ? `${path}.${key}` : key);
    const missing = (key, why = '') => ({
        path: at(key), message: `is missing${why}: ${properties[key]?.description}`,
    });
    const absent = (key) => !Object.hasOwn(value, key) || value[key] === undefined;
    const problems = (schema.required ?? []).filter(absent).map((key) => missing(key));
    for (const condition of schema.allOf ?? []) {
        const applies = Object.entries(condition.if.properties).every(([key, wanted]) => value[key] === wanted.const);
        if (!applies)
            continue;
        const why = Object.entries(condition.if.properties).map(([key, wanted]) => `, and "${key}": "${wanted.const}" needs it`).join('');
        problems.push(...condition.then.required.filter(absent).map((key) => missing(key, why)));
    }
    for (const key of Object.keys(value)) {
        if (value[key] === undefined)
            continue;
        if (Object.hasOwn(properties, key))
            problems.push(...checkSchema(properties[key], value[key], at(key)));
        else
            problems.push({ path: at(key), message: `is not a field here; the fields are ${Object.keys(properties).join(', ')}` });
    }
    // Lists are long, so a problem inside an entry also says which entry by its id.
    const name = path.endsWith(']') && typeof value.id === 'string' && value.id !== '' ? ` (in "${value.id}")` : '';
    return problems.map((problem) => ({ ...problem, message: problem.message + name }));
}
/** Checks the variant the value's fields point at, so the message is about that one and not about all of them. */
function checkVariants(schema, variants, value, path) {
    const keys = isRecord(value) ? Object.keys(value) : [];
    const meant = keys.length > 0
        ? variants.find((variant) => keys.every((key) => Object.hasOwn(variant.properties ?? {}, key)))
        : undefined;
    return meant ? checkSchema(meant, value, path) : [{ path, message: `must be ${schema.title}` }];
}
//# sourceMappingURL=schema.js.map