// `./deck/layout`: the scene model and layoutDeck. Browser-safe: no Node
// builtins, no font files; metrics come from the caller.
export * from './scene';
export * from './metrics';
export { RULES, GEOMETRY, FONT_PAIRS, layoutTheme, mixHex, type LayoutTheme } from './rules';
export { layoutDeck, sceneFaces } from './layoutDeck';
export { niceAxis } from './chart';
export { wrapLine, normalizeText } from './text';
export type { LayoutOptions } from './layouts';
