"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.castLines = castLines;
/**
 * Every stored line a character can say, in the exact words: who they are, the
 * events they speak in (a visit's first line, its points and its last), then the
 * facts they hold, then their ways of not knowing, each text once per character.
 * Whatever records the lines, checks that none is missing or plays them reads
 * this list, so they cannot disagree. What a visitor says in words written
 * during the round is in the session log and not here.
 *
 * For the facilitator's side only: it holds events that have not happened and
 * facts nobody has asked for.
 */
function castLines(pack) {
    const lines = [
        ...pack.cast.flatMap(({ id, intro }) => (intro === undefined ? [] : [{ castId: id, text: intro }])),
        ...pack.events.flatMap(({ who, text, visit }) => (who === undefined ? [] : [
            ...(text === undefined ? [] : [text]),
            ...(visit ? [visit.opens, ...visit.points.map(({ stored }) => stored), visit.closes] : []),
        ].map((said) => ({ castId: who, text: said })))),
        ...pack.facts.map(({ holder, text }) => ({ castId: holder, text })),
        ...pack.cast.flatMap(({ id, deflections }) => deflections.map((text) => ({ castId: id, text }))),
    ];
    const said = new Set();
    return lines.filter(({ castId, text }) => {
        const line = JSON.stringify([castId, text]);
        if (said.has(line))
            return false;
        said.add(line);
        return true;
    });
}
//# sourceMappingURL=castLines.js.map