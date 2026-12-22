import type { CastId, ScenarioPack } from './ScenarioPack';

export interface CastLine {
  castId: CastId;
  text: string;
}

/**
 * Every line a character can say, in the exact words: the events they speak in,
 * then the facts they hold, then their ways of not knowing, each text once per
 * character. Whatever records the lines, checks that none is missing or plays
 * them reads this list, so they cannot disagree.
 *
 * For the facilitator's side only: it holds events that have not happened and
 * facts nobody has asked for.
 */
export function castLines(pack: ScenarioPack): CastLine[] {
  const lines: CastLine[] = [
    ...pack.events.flatMap(({ who, text }) => (who !== undefined && text !== undefined ? [{ castId: who, text }] : [])),
    ...pack.facts.map(({ holder, text }) => ({ castId: holder, text })),
    ...pack.cast.flatMap(({ id, deflections }) => deflections.map((text) => ({ castId: id, text }))),
  ];
  const said = new Set<string>();
  return lines.filter(({ castId, text }) => {
    const line = JSON.stringify([castId, text]);
    if (said.has(line)) return false;
    said.add(line);
    return true;
  });
}
