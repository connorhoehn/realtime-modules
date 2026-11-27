// `./deck/layout`: the scene model and layoutDeck. Browser-safe: no Node
// builtins, no font files; metrics come from the caller.
export * from './scene';
export * from './metrics';
export { RULES, GEOMETRY, FONT_PAIRS, layoutTheme, layoutThemeOf, themeSpecOf, mixHex, type LayoutTheme } from './rules';
export {
  BUILTIN_THEMES, PRODUCT_THEME, ENGINEERING_THEME, PLAIN_THEME, builtinTheme, titleSteps,
  relativeLuminance, contrastRatio, requiredContrast, CONTRAST_PAIRS, HEX_COLOR,
  validateDeckTheme, assertDeckTheme, THEME_ID_PATTERN, MIN_SERIES_COLORS, MAX_SERIES_COLORS, TYPE_SIZE_BOUNDS,
  MAX_RULE_WEIGHT, MAX_CORNER_RADIUS, deckThemeFromTokens, adjustForContrast, normalizeHex, CONTRAST_STEP,
  type DeckTokenInput, type DeckBrand, type DeckThemeFromTokens,
  type DeckThemeSpec, type DeckThemeColors, type DeckTypeRole, type DeckTypeStyle, type DeckFontWeight, type DeckLogoPlacement,
} from './themes';
export { layoutDeck, sceneFaces } from './layoutDeck';
export { niceAxis } from './chart';
export { slideCapacity, CAPACITY_SAMPLE, type SlideCapacity, type RegionCapacity } from './capacity';
export { wrapLine, normalizeText } from './text';
export type { LayoutOptions } from './layouts';
