// What a pack's check script found when it tried a release. The script prints
// it as JSON, so it comes from outside and is read here field by field.

import { isRecord } from './schema';

export interface ReleaseExample {
  id: string;
  from: string;
  subject: string;
  text: string;
  /** Why this one is worth looking at. */
  why: string;
}

export interface ReleaseResult {
  ok: boolean;
  /** One line that says how it went. */
  headline: string;
  numbers: Record<string, number>;
  /** The cases worth talking about, the most costly first. */
  examples: ReleaseExample[];
}

/** The result as it was printed, or undefined when it is not one. */
export function releaseResult(value: unknown): ReleaseResult | undefined {
  if (!isRecord(value)) return undefined;
  const { ok, headline, numbers, examples } = value;
  if (typeof ok !== 'boolean' || typeof headline !== 'string' || !isRecord(numbers) || !Array.isArray(examples)) return undefined;
  if (!Object.values(numbers).every((number) => typeof number === 'number' && Number.isFinite(number))) return undefined;
  const read = examples.map(releaseExample);
  if (read.some((example) => example === undefined)) return undefined;
  return { ok, headline, numbers: { ...numbers } as Record<string, number>, examples: read as ReleaseExample[] };
}

function releaseExample(value: unknown): ReleaseExample | undefined {
  if (!isRecord(value)) return undefined;
  const { id, from, subject, text, why } = value;
  const all = [id, from, subject, text, why];
  return all.every((part) => typeof part === 'string') ? { id, from, subject, text, why } as ReleaseExample : undefined;
}
