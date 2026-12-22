import type { SheetSnapshot, SheetView } from './types';
export declare const EMPTY_VIEW: SheetView;
/** The ids of the rows this view shows, in its order. A sort or filter on a column that has gone is passed over. */
export declare function viewRows(snapshot: SheetSnapshot, view: SheetView): string[];
//# sourceMappingURL=view.d.ts.map