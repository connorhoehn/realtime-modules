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
    allOf?: {
        if: {
            properties: Record<string, {
                const: string;
            }>;
            required: string[];
        };
        then: {
            required: string[];
        };
    }[];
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
type OptionalRule<T> = Omit<Rule<T>, 'optional'> & {
    optional: true;
};
type Fields<T> = {
    [K in keyof T]-?: undefined extends T[K] ? OptionalRule<Exclude<T[K], undefined>> : Rule<T[K]>;
};
export declare function optional<T>({ schema }: Rule<T>): OptionalRule<T>;
/** Text that is not blank; with a `format`, text of that shape or length. */
export declare function text(description: string, format?: {
    title: string;
    pattern: string;
} | {
    maxLength: number;
}): Rule<string>;
/** One of a few words, each with what it means. */
export declare function choice<T extends string>(description: string, meanings: Record<T, string>): Rule<T>;
export declare function flag(description: string): Rule<boolean>;
export declare function number(description: string, bounds: Pick<JsonSchema, 'minimum' | 'maximum' | 'exclusiveMinimum'>): Rule<number>;
export declare function list<T>(description: string, item: Rule<T>, limits?: Pick<JsonSchema, 'minItems' | 'maxItems' | 'uniqueItems'>): Rule<T[]>;
/**
 * An object with these fields and no others. `needs` names fields that one value
 * of a field makes necessary: `{ does: { say: ['who', 'text'] } }`.
 */
export declare function object<T extends object>(description: string, fields: Fields<T>, needs?: {
    [K in keyof T]?: Record<Extract<T[K], string>, (keyof T & string)[]>;
}): Rule<T>;
/** One of several objects, told apart by the fields they have. `title` shows them all. */
export declare function either<T extends object[]>(description: string, title: string, ...variants: {
    [K in keyof T]: Rule<T[K]>;
}): Rule<T[number]>;
/** Every place `value` breaks `schema`, in the order a reader meets them. */
export declare function checkSchema(schema: JsonSchema, value: unknown, path?: string): SchemaProblem[];
export declare function isRecord(value: unknown): value is Record<string, unknown>;
export {};
//# sourceMappingURL=schema.d.ts.map