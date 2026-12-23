// Scenario engine: the pack contract, its checks and JSON Schema, and the state
// of a round computed from the pack and the session log. Browser-safe; nothing
// here reads a file, a clock or a socket.
export * from './ScenarioPack';
export { validatePack, type PackProblem, type PackValidation } from './validatePack';
export * from './packFromFiles';
export * from './packHash';
export * from './castLines';
export * from './sessionLog';
export * from './ScenarioState';
export * from './reduceScenario';
export * from './commands';
export * from './comparability';
export * from './participantView';
export * from './releaseResult';
export { checkStandings, newlySeen, SPOKEN_KIND, type CheckStanding } from './checks';
export { packContentPaths, packFilePaths } from './packFiles';
export { MAX_LINE_CHARS, SCENARIO_PACK_SCHEMA } from './packSchema';
export type { JsonSchema } from './schema';
