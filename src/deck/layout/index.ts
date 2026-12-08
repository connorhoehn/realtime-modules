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
  styledTheme, DECK_STYLES, DECK_STYLE_PRESETS, styleComposition, type DeckStylePreset, type DeckComposition, type DeckMotifDecoration, DEFAULT_GRID, DEFAULT_NUMBER_STYLE, NUMBER_SIZE_BOUNDS, GRID_BOUNDS, type DeckStyle,
  type DeckTokenInput, type DeckBrand, type DeckThemeFromTokens,
  type DeckThemeSpec, type DeckThemeColors, type DeckTypeRole, type DeckTypeStyle, type DeckFontWeight, type DeckLogoPlacement,
} from './themes';
export { layoutDeck, sceneFaces } from './layoutDeck';
export { niceAxis, axisIncludesZero } from './chart';
export { slideCapacity, CAPACITY_SAMPLE, type SlideCapacity, type RegionCapacity } from './capacity';
export { wrapLine, normalizeText } from './text';
export type { LayoutOptions } from './layouts';
export { parsePath, transformPath, pathData, type PathCommand } from './path';
export { ICON_NAMES, ICON_PATHS, ICON_CATALOGUE, ICON_CATEGORIES, type DeckIconName, type DeckIconCategory } from './icon-data';
export { iconElement, isIconName, iconSvg, type IconSvgOptions } from './icons';
export {
  GRAPHICS, GRAPHIC_NAMES, GRAPHIC_CATEGORIES, GRAPHICS_CATALOGUE, isGraphicName, graphicElements, graphicSvg, graphicTones, decorationOf, placeDecoration, defaultPlacement, CORNER_BLEEDS,
  type DeckGraphicName, type DeckGraphicCategory, type GraphicTone, type GraphicOptions, type GraphicSvgOptions, type DecorationPlacement,
} from './graphics';
export { BULLET_ROWS, RICH_LAYOUT_GEOMETRY, bulletChip, bulletRowBase, bulletTextWidth, richBodyFrame, richTitleZone, fieldTextFrame } from './rich';
export {
  editableRegions, getAtPath, setAtPath, setInDeck, isEditablePath, parseFieldPath, pathKind, regionText, EDITABLE_PATHS, REGION_PAD,
  type EditableRegion, type EditableRegionOptions, type RegionTextStyle,
} from './regions';
