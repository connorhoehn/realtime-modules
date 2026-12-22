// A pack from the fixtures folder, and a small host: it keeps a log the way a
// store does and fires what is due the way a server's tick does.

import * as fs from 'fs';
import * as path from 'path';
import {
  commandToEntry, dueEvents, packFromFiles, reduceScenario,
  type ScenarioCommand, type ScenarioPack, type ScenarioState, type SessionLogActor, type SessionLogDraft, type SessionLogEntry,
} from '../../src/scenario';

export const START = Date.UTC(2026, 11, 22, 9, 0, 0);
export const MINUTE = 60_000;

export const LEAD: SessionLogActor = { kind: 'panel', id: 'lead' };
export const PARTICIPANT: SessionLogActor = { kind: 'candidate', id: 'guest' };
export const SYSTEM: SessionLogActor = { kind: 'system', id: 'host' };

export function filesOf(folder: string): Record<string, string> {
  const root = path.join(__dirname, 'fixtures', folder);
  return Object.fromEntries(fs.readdirSync(root).filter((name) => /\.(json|md)$/.test(name)).map((name) => [name, fs.readFileSync(path.join(root, name), 'utf8')]));
}

export function fixturePack(folder = 'steering-rehearsal'): ScenarioPack {
  const result = packFromFiles(filesOf(folder));
  if (!result.ok) throw new Error(JSON.stringify(result.problems, null, 2));
  return result.pack;
}

export class TestRound {
  readonly log: SessionLogEntry[] = [];
  now = START;

  constructor(readonly pack: ScenarioPack) {}

  get state(): ScenarioState {
    return reduceScenario(this.pack, this.log, this.now);
  }

  append(draft: SessionLogDraft): SessionLogEntry {
    const entry = { ...draft, seq: this.log.length + 1, at: this.now };
    this.log.push(entry);
    return entry;
  }

  /** Runs a command, and answers with the refusal when there is one. */
  command(command: ScenarioCommand, actor = LEAD): string | undefined {
    const answer = commandToEntry(this.state, command, actor);
    if (!answer.ok) return answer.refusal;
    this.append(answer.entry);
    return undefined;
  }

  /** Lets time pass without the host looking. */
  pass(minutes: number): this {
    this.now += minutes * MINUTE;
    return this;
  }

  /** What a host does on each tick: fires everything that is due. Answers with the ids. */
  tick(): string[] {
    const fired: string[] = [];
    for (const event of dueEvents(this.state)) {
      if (this.command({ type: 'fire', eventId: event.id }, SYSTEM) === undefined) fired.push(event.id);
    }
    return fired;
  }

  /** Time passing with a tick every quarter of a minute. */
  play(minutes: number): string[] {
    const fired: string[] = [];
    for (let quarter = 0; quarter < minutes * 4; quarter += 1) fired.push(...this.pass(0.25).tick());
    return fired;
  }

  event(id: string): ScenarioState['events'][number] {
    return this.state.events.find(({ event }) => event.id === id)!;
  }
}
