// React side of `./sheet`, on a subpath of its own so the model stays usable
// on a server and in an agent's tools without React.
export { useSharedSheet } from './useSharedSheet';
export type { SheetActor, SheetPeer, UseSharedSheetOptions, UseSharedSheetReturn } from './useSharedSheet';
