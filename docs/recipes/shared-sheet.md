# Recipe: Shared sheet

A spreadsheet several people edit at once, kept in a Yjs document. `./sheet`
is the model: no React and no socket, so a server or an agent's tools use the
same one as the browser. `./sheet/client` is the hook. The document travels on
the [collaborative documents](./collab-docs.md) stack, so there is no server
feature, channel or environment variable of its own to set up.

## Server: put something in it

```ts
import { seedSheet, sheetFromCsv } from '@connorhoehn/realtime-modules/sheet';

seedSheet(ydoc, sheetFromCsv(csvText));   // false if the sheet already has something in it
```

Seeding twice at the same moment gives one sheet. Seed large files on the
server: a browser sends one change as one frame, and the gateway refuses
frames over its `maxPayload` (1 MiB by default, roughly 10,000 cells).

## Client: one person at the sheet

```tsx
import { useYjsDoc } from '@connorhoehn/realtime-modules/client';
import { evaluate, viewRows } from '@connorhoehn/realtime-modules/sheet';
import { useSharedSheet } from '@connorhoehn/realtime-modules/sheet/client';

const { ydoc, provider } = useYjsDoc({ documentId, ws, onMessage });
const sheet = useSharedSheet({ ydoc, awareness: provider?.awareness, actor: { id, name, color } });

const rowIds = viewRows(sheet.snapshot, sheet.view);        // this person's sort and filter
evaluate(sheet.snapshot, rowIds[0], colId);                 // a value, or { error, message }
sheet.apply([{ op: 'set', cells: [{ rowId, colId, value: '=SUM(Headcount)' }] }]);
```

`SharedSheet` in ui-components draws it.

- `apply` returns the ids of new rows and columns (`inserted`) and what was not
  done and why (`refused`). It does the rest.
- `undo` takes back this person's last change. It leaves alone a cell somebody
  else has written since, and a row they have written in.
- `setView` sorts and filters for this person only. `applyViewForEveryone`
  makes the sort the order for everybody.
- Two sheets in one document need two `name`s.

## Ops

`set`, `insert-rows`, `delete-rows`, `insert-column`, `update-column`,
`delete-column`, `apply-order`. Rows and columns are named by id, never by
position, so an edit follows its row wherever somebody else moves it. The
column's type decides how a cell is read and is not written into the cells:
changing it back gives back what was typed.

## Formulas

| Written | Reads |
|---|---|
| `SUM(Headcount)` | every entry of the column, by title |
| `[Headcount] * 2` | this row's cell |
| `SUM('Cost - net')` | a title that could be read as something else, in quotes |

`+ - * /` and brackets, `= <> < <= > >=`, and `SUM AVERAGE COUNT COUNTIF MIN
MAX IF`. A condition is `COUNTIF(Status, "done")`, `COUNTIF(Headcount, > 5)` or
`COUNTIF(Headcount, ">5")`.

- A cell that totals its own column is not one of the column's entries. So
  `=SUM(Cost)` can stand under the costs, and `=[Cost] / SUM(Cost)` is not
  halved by it.
- `COUNT` counts numbers and dates. `MIN` and `MAX` of a date column are dates.
- Formulas keep the column's id, so renaming a column changes how they read and
  not what they give.
- A mistake, a missing column or a cycle is `{ error, message }` with a sentence
  for the person at the cell.

## CSV

`sheetFromCsv` takes the titles from the first record and guesses each column's
type. `007` and `12E4` stay text, and so does `3/4/2026` unless another date in
the column shows which number is the day. `dropped` says what was over the limits
(5,000 rows, 60 columns). `sheetToCsv(snapshot, view?)` writes results, starts
with a byte order mark so that Excel reads accents, and puts an apostrophe in
front of text a spreadsheet program would run as a formula.
