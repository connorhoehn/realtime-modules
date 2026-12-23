// A small JSON Schema builder and the checker that runs what it builds. The
// exported schema and `validatePack` are one object: an editor completes against
// it and the checker walks it, so a rule cannot be in one and not the other. The
// builder also ties each field to its TypeScript type: a field missing here, or
// one marked optional in only one place, does not compile.
//
// `description` says what a field is for and `title` says what a value must look
// like. Both are ordinary JSON Schema words, and both go into the messages.

export interface JsonSchema {
  $schema?: string;
  title?: string;
  description?: string;
  type?: 'object' | 'array' | 'string' | 'number' | 'boolean';
  enum?: string[];
  pattern?: string;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: false;
  anyOf?: JsonSchema[];
  /** Fields one kind of object needs and another does not. */
  allOf?: { if: { properties: Record<string, { const: string }>; required: string[] }; then: { required: string[] } }[];
}

export interface SchemaProblem {
  path: string;
  message: string;
}

/** A schema for exactly `T`: the function type makes a rule for a narrower or a wider type an error. */
export interface Rule<T> {
  schema: JsonSchema;
  optional: false;
  readonly describes?: (value: T) => T;
}

type OptionalRule<T> = Omit<Rule<T>, 'optional'> & { optional: true };

type Fields<T> = {
  [K in keyof T]-?: undefined extends T[K] ? OptionalRule<Exclude<T[K], undefined>> : Rule<T[K]>;
};

const rule = <T>(schema: JsonSchema): Rule<T> => ({ schema, optional: false });

export function optional<T>({ schema }: Rule<T>): OptionalRule<T> {
  return { schema, optional: true };
}

/** Text that is not blank; with a `format`, text of that shape or length. */
export function text(description: string, format?: { title: string; pattern: string } | { maxLength: number }): Rule<string> {
  return rule({ type: 'string', description, pattern: '\\S', ...format });
}

/** One of a few words, each with what it means. */
export function choice<T extends string>(description: string, meanings: Record<T, string>): Rule<T> {
  const words = Object.keys(meanings) as T[];
  const title = words.map((word) => `"${word}" (${meanings[word]})`).join(', ');
  return rule({ type: 'string', description, title, enum: words });
}

export function flag(description: string): Rule<boolean> {
  return rule({ type: 'boolean', description });
}

export function number(description: string, bounds: Pick<JsonSchema, 'minimum' | 'maximum' | 'exclusiveMinimum'>): Rule<number> {
  return rule({ type: 'number', description, ...bounds });
}

export function list<T>(description: string, item: Rule<T>, limits: Pick<JsonSchema, 'minItems' | 'maxItems' | 'uniqueItems'> = {}): Rule<T[]> {
  return rule({ type: 'array', description, items: item.schema, ...limits });
}

/**
 * An object with these fields and no others. `needs` names fields that one value
 * of a field makes necessary: `{ does: { say: ['who', 'text'] } }`.
 */
export function object<T extends object>(
  description: string,
  fields: Fields<T>,
  needs: { [K in keyof T]?: Record<Extract<T[K], string>, (keyof T & string)[]> } = {},
): Rule<T> {
  const entries = Object.entries(fields as Record<string, Rule<unknown> | OptionalRule<unknown>>);
  const conditions = Object.entries<Record<string, string[]>>(needs as Record<string, Record<string, string[]>>).flatMap(
    ([field, byValue]) => Object.entries(byValue)
      .filter(([, required]) => required.length > 0)
      .map(([value, required]) => ({
        if: { properties: { [field]: { const: value } }, required: [field] },
        then: { required },
      })),
  );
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
export function either<T extends object[]>(description: string, title: string, ...variants: { [K in keyof T]: Rule<T[K]> }): Rule<T[number]> {
  return rule({ description, title, anyOf: variants.map(({ schema }) => schema) });
}

/** Every place `value` breaks `schema`, in the order a reader meets them. */
export function checkSchema(schema: JsonSchema, value: unknown, path = ''): SchemaProblem[] {
  if (schema.anyOf) return checkVariants(schema, schema.anyOf, value, path);
  if (typeOf(value) !== schema.type) {
    return [{ path, message: `must be ${NAMES[schema.type ?? 'object']}, and this is ${NAMES[typeOf(value)] ?? 'nothing'}` }];
  }
  if (Array.isArray(value)) return checkList(schema, value, path);
  if (isRecord(value)) return checkObject(schema, value, path);
  const message = typeof value === 'string' ? textProblem(schema, value) : typeof value === 'number' ? numberProblem(schema, value) : undefined;
  return message ? [{ path, message }] : [];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeOf(value) === 'object';
}

const NAMES: Record<string, string> = {
  object: 'an object', array: 'a list', string: 'text in quotes', number: 'a number', boolean: 'true or false',
};

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  // NaN and Infinity have no form in JSON, so they count as nothing.
  if (typeof value === 'number' && !Number.isFinite(value)) return 'null';
  return typeof value;
}

function textProblem(schema: JsonSchema, value: string): string | undefined {
  if (value.trim() === '') return 'is empty';
  if (schema.enum && !schema.enum.includes(value)) return `"${value}" is not one of ${schema.title}`;
  if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) return `"${value}" is not ${schema.title}`;
  if (schema.maxLength !== undefined && value.length > schema.maxLength) return `must be at most ${schema.maxLength} characters, and this is ${value.length}`;
  return undefined;
}

function numberProblem(schema: JsonSchema, value: number): string | undefined {
  if (schema.minimum !== undefined && value < schema.minimum) return `must be ${schema.minimum} or more, and this is ${value}`;
  if (schema.maximum !== undefined && value > schema.maximum) return `must be ${schema.maximum} or less, and this is ${value}`;
  if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
    return `must be more than ${schema.exclusiveMinimum}, and this is ${value}`;
  }
  return undefined;
}

function checkList(schema: JsonSchema, value: unknown[], path: string): SchemaProblem[] {
  const problems: SchemaProblem[] = [];
  if (schema.minItems !== undefined && value.length < schema.minItems) {
    problems.push({ path, message: `needs at least ${schema.minItems === 1 ? 'one entry' : `${schema.minItems} entries`}: ${schema.description}` });
  }
  if (schema.maxItems !== undefined && value.length > schema.maxItems) {
    problems.push({ path, message: `may have at most ${schema.maxItems} entries, and this has ${value.length}` });
  }
  value.forEach((item, index) => {
    const at = `${path}[${index}]`;
    if (schema.uniqueItems && value.indexOf(item) < index) problems.push({ path: at, message: `"${String(item)}" is in the list twice` });
    problems.push(...checkSchema(schema.items ?? {}, item, at));
  });
  return problems;
}

function checkObject(schema: JsonSchema, value: Record<string, unknown>, path: string): SchemaProblem[] {
  const properties = schema.properties ?? {};
  const at = (key: string): string => (path ? `${path}.${key}` : key);
  const missing = (key: string, why = ''): SchemaProblem => ({
    path: at(key), message: `is missing${why}: ${properties[key]?.description}`,
  });
  const absent = (key: string): boolean => !Object.hasOwn(value, key) || value[key] === undefined;

  const problems = (schema.required ?? []).filter(absent).map((key) => missing(key));
  for (const condition of schema.allOf ?? []) {
    const applies = Object.entries(condition.if.properties).every(([key, wanted]) => value[key] === wanted.const);
    if (!applies) continue;
    const why = Object.entries(condition.if.properties).map(([key, wanted]) => `, and "${key}": "${wanted.const}" needs it`).join('');
    problems.push(...condition.then.required.filter(absent).map((key) => missing(key, why)));
  }
  for (const key of Object.keys(value)) {
    if (value[key] === undefined) continue;
    if (Object.hasOwn(properties, key)) problems.push(...checkSchema(properties[key], value[key], at(key)));
    else problems.push({ path: at(key), message: `is not a field here; the fields are ${Object.keys(properties).join(', ')}` });
  }
  // Lists are long, so a problem inside an entry also says which entry by its id.
  const name = path.endsWith(']') && typeof value.id === 'string' && value.id !== '' ? ` (in "${value.id}")` : '';
  return problems.map((problem) => ({ ...problem, message: problem.message + name }));
}

/** Checks the variant the value's fields point at, so the message is about that one and not about all of them. */
function checkVariants(schema: JsonSchema, variants: JsonSchema[], value: unknown, path: string): SchemaProblem[] {
  const keys = isRecord(value) ? Object.keys(value) : [];
  const meant = keys.length > 0
    ? variants.find((variant) => keys.every((key) => Object.hasOwn(variant.properties ?? {}, key)))
    : undefined;
  return meant ? checkSchema(meant, value, path) : [{ path, message: `must be ${schema.title}` }];
}
