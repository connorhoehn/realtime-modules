# Deck layout: the scene model

`layoutDeck(spec, theme, fonts, options?)` turns a validated `DeckSpec` into one **scene** per slide (plus the Sources slide) and a list of **findings**. Four painters read the scenes: `./deck/paint-pptx`, `./deck/paint-svg`, `./deck/paint-pdf` and `./deck/paint-png`. Layout is written once; painters switch on element kind only and never on the slide layout.

## Units and stage

Points (72 per inch) on a 960 x 540 stage (13.333 x 7.5 in). The SVG uses points as user units, so a 28 pt title is 28 in every painter. Coordinates are rounded to 0.01 pt.

## The element union

| Kind | Carries |
| --- | --- |
| `text` | a box, role, font pair, style, size, colour, exact line pitch, letter spacing, alignment, paragraphs, `usedHeight` |
| `rect` | a box, fill or none, optional stroke (colour, width, dashed) |
| `line`, `polyline`, `circle` | geometry, colour, width |
| `image` | a frame, an asset id (null today), alt text, fit; no bytes |
| `chart` | data (labels, series with colours) plus every decision layout made (axis min, max and step, label skip, legend, fonts, line width) and drawn `parts` |
| `table` | column widths, rows with measured heights, cells (text, style, colour, link), padding, rule colour and drawn `parts` |

`parts` of a chart or table are only text, rect, line, polyline and circle.

## Two forms of every paragraph

Each paragraph carries its text **unbroken** (`text`, whitespace collapsed) and its **measured lines** (`lines`: text, left offset, baseline from the box top, width). PowerPoint gets the unbroken text, so it stays editable, and is told everything that decides where it breaks lines: the office family, size, zero insets, the exact pitch, the hanging bullet indent and the space before. SVG and PDF draw the measured lines at their baselines. Agreement rests on the font pair being metric-identical. The first baseline centres the font's ascent plus descent in the line pitch.

## Fonts

A font pair is `{ office, embedded }`: `Calibri`/`Carlito` for `product`, `Arial`/`Liberation Sans` for `plain` and, until a monospace pair is bundled, `engineering` (which names Consolas in the old renderer). The `.pptx` names the office family; measuring, SVG, PNG and PDF use the embedded one. Layout takes metrics as an interface (`FontMetrics`), so it runs in a browser; `./deck/fonts` reads the bundled files with fontkit in Node, and `metricsFromTables` builds metrics from plain data. Kerning is on in measuring, SVG, PDF and PNG, and the `.pptx` writes `kern="100"` on every run.

## Fitting and findings

- Titles try each size step on one line (cover 40/36/32/28, section 34/32/30/28, content 28/26/24), then wrap at the last step. Wrapping is a `title-wrapped` finding; more than two lines, or taller than the region, is an `overflow`.
- Body text keeps its size (18 pt bullets, 1.4 pitch, 10 pt between bullets, 20 pt hanging indent) and wraps. Running past its region is an `overflow` with `byPoints` and the first bullet that crosses. Nothing is shrunk or cut silently.
- Chart labels that do not fit their slot are thinned to every nth label, a `crowded` finding; the same skip goes to the PowerPoint chart.
- A box exactly full fits; anything past it by more than 1e-6 pt overflows.

## What a painter may and may not decide

A painter converts units, maps colours and fonts to its format, and draws. It may not measure, wrap, shrink, move or drop anything, and may not branch on slide layout. Allowed format-specific choices: PowerPoint's `fit: shrink` as a safety net only, and the SVG drawing a link as plain text (the SVG must stay inert: no `href` or `src`). An `image` element draws nothing until assets exist; the layout draws its frame and caption.

## Adding a layout

1. Add the layout name and payload to `DeckSpec` and its validator.
2. Write one `LayoutFn` in `layouts.ts`: build elements from regions in `GEOMETRY`, set text with `setText`, `fitTitle` or `fitBody`, and report anything that does not fit with `reportOverflow`.
3. Add a slide using it to the test fixtures; the region and determinism tests then cover it, and the snapshots show it. No painter changes unless the layout needs a new element kind.

## Known limits

- How PowerPoint (or Keynote, Google Slides, LibreOffice) renders the `.pptx` is not verified by any renderer: line breaks, first-baseline position, chart plot area and `normAutofit` are unchecked.
- Carlito against Calibri is unverified (Liberation Sans against Arial was measured identical).
- Measuring, pdfkit and resvg apply standard ligatures (fi, fl, tf); PowerPoint probably does not. Widths can differ by a fraction of a point on those pairs.
- Letter-spaced text (the eyebrow) extracts from the PDF with spaces between letters; pptxgenjs writes it with `kern="0"`.
- resvg kills the process when an SVG names a family it was not given; `paintPng` refuses such scenes first, but rasterising out of process is still safer.
- fontkit 3 is ES-module only: `./deck/fonts`, `./deck/paint-pdf` and `./deck/paint-png` need a Node that can `require()` ES modules (20.19+ or 22.12+).
