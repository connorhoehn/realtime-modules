# Deck layout: the scene model

`layoutDeck(spec, theme, fonts, options?)` (`theme` a `DeckThemeSpec`, or the older `LayoutTheme`) turns a validated `DeckSpec` into one **scene** per slide (plus the Sources slide: when one row per source overflows it, the same rows first try a denser table (`dense`, about twelve rows); past that, sources of one conversation (`group`, else `documentId`) collapse into one row; only if those still overflow does it paginate into `sources`, `sources-2`, ... titled "Sources (1 of 2)") and a list of **findings**. Four painters read the scenes: `./deck/paint-pptx`, `./deck/paint-svg`, `./deck/paint-pdf` and `./deck/paint-png`. Layout is written once; painters switch on element kind only and never on the slide layout.

## Units and stage

Points (72 per inch) on a 960 x 540 stage (13.333 x 7.5 in). The SVG uses points as user units, so a 28 pt title is 28 in every painter. Coordinates are rounded to 0.01 pt.

## The element union

| Kind | Carries |
| --- | --- |
| `text` | a box, role, font pair, style, size, colour, exact line pitch, letter spacing, alignment, paragraphs, `usedHeight` |
| `rect` | a box, fill or none, optional stroke (colour, width, dashed), optional corner `radius` |
| `line`, `polyline`, `circle` | geometry, colour, width |
| `polygon` | points and a fill (pie wedges; only inside a chart's `parts`) |
| `image` | a frame, an asset id (null today), alt text, fit; no bytes |
| `chart` | data (labels, series with colours) plus every decision layout made (axis min, max and step, label skip, legend, fonts, line width) and drawn `parts` |
| `table` | column widths, rows with measured heights, cells (text, style, colour, link), padding, rule colour and drawn `parts` |

`parts` of a chart or table are only text, rect, line, polyline, circle and polygon.

## Two forms of every paragraph

Each paragraph carries its text **unbroken** (`text`, whitespace collapsed) and its **measured lines** (`lines`: text, left offset, baseline from the box top, width). PowerPoint gets the unbroken text, so it stays editable, and is told everything that decides where it breaks lines: the office family, size, zero insets, the exact pitch, the hanging bullet indent and the space before. SVG and PDF draw the measured lines at their baselines. Agreement rests on the font pair being metric-identical. The first baseline centres the font's ascent plus descent in the line pitch.

## Themes

A theme is data, `DeckThemeSpec` (`themes.ts`): colour roles (`background`, `surface`, `text`, `muted`, `accent`, `accentInk`, `rule`, six to eight `series`), a type scale by role (`display`, `title`, `subtitle`, `body`, `caption`, each a size and a weight), a font pair from `FONT_PAIRS`, an optional logo (`{ assetId, placement }`: top-left or top-right above the eyebrow, or footer-left or footer-right in the footer row, which then makes room), `ruleWeight` (the accent rule's height), `cornerRadius` (panels; a `rect` carries `radius` only when it is above 0) and `footer` (`deckTitle`, `pageNumbers`; neither means no footer element).

- The built-ins `product`, `engineering` and `plain` carry exactly the old palette, and their type scale gives the old title steps: a cover runs from `display` down by 4 to `title`, a section from halfway between them down by 2, a content slide `title`, -2, -4 (`titleSteps`). `layoutThemeOf(spec)` is the one place a spec becomes the palette layout draws with.
- `validateDeckTheme` checks hex colours, size bounds, the font pair and contrast (`CONTRAST_PAIRS`): text and muted on the background, text on the surface, the accent on the background, the accent ink on the accent. A pair whose roles are only display or title needs 3:1, any other 4.5:1; the accent sets the eyebrow and links, so it needs 4.5:1. Muted text never sits on the surface in any layout, so that pair is not checked (`product` would fail it at 4.34:1).
- `deckThemeFromTokens(tokens, brand?)` maps design-token values to a theme and fixes contrast in 5% steps toward black or white, listing every change in `adjustments`. The caller passes the token values; the engine never imports the design system.

**The reference rule.** A deck names its theme and never describes it: `DeckSpec.theme` is a built-in name or `{ ref }`, a theme id the host resolves (and validates) before calling `layoutDeck`. The validator refuses a theme object carrying anything but `ref`. `DECK_THEME_RULE` is the sentence a model is given; the host appends the ids it offers.

## Fonts

A font pair is `{ office, embedded }`: `Calibri`/`Carlito` for `product`, `Arial`/`Liberation Sans` for `plain` and, until a monospace pair is bundled, `engineering` (which names Consolas in the old renderer). The `.pptx` names the office family; measuring, SVG, PNG and PDF use the embedded one. Layout takes metrics as an interface (`FontMetrics`), so it runs in a browser; `./deck/fonts` reads the bundled files with fontkit in Node, and `metricsFromTables` builds metrics from plain data. Kerning is on in measuring, SVG, PDF and PNG, and the `.pptx` writes `kern="100"` on every run.

## Fitting and findings

- Titles try each size step on one line (cover 40/36/32/28, section 34/32/30/28, content 28/26/24), then wrap at the last step. Wrapping is a `title-wrapped` finding; more than two lines, or taller than the region, is an `overflow`.
- Body text keeps its size (18 pt bullets, 1.4 pitch, 10 pt between bullets, 20 pt hanging indent) and wraps. Running past its region is an `overflow` with `byPoints` and the first bullet that crosses. Nothing is shrunk or cut silently.
- Chart labels that do not fit their slot are thinned to every nth label, a `crowded` finding; the same skip goes to the PowerPoint chart.
- A box exactly full fits; anything past it by more than 1e-6 pt overflows.

## What a painter may and may not decide

A painter converts units, maps colours and fonts to its format, and draws. It may not measure, wrap, shrink, move or drop anything, and may not branch on slide layout. Allowed format-specific choices: PowerPoint's `fit: shrink` as a safety net only, and the SVG drawing a link as plain text (the SVG must stay inert: no `href` or `src`). An `image` element draws nothing until assets exist; the layout draws its frame and caption.

## The layouts

| Layout | Payload | Limits | Draws |
| --- | --- | --- | --- |
| `key-figures` | `figures` | 2 to 4; value 12, label 60, delta 24 characters | a hairline, the value at the display size in the accent, the label (3 lines), the delta; the block centred in the body |
| `table` | `table: { header, rows }` | 1 to 5 columns, 1 to 8 rows, cells 40 characters | a native table; columns share the width by their widest cell (at least 80 pt) |
| `comparison` | `comparison: { left, right, verdict? }` | 1 to 5 points of 120 characters, titles 40, verdict 140 | two headed columns of bullets, the verdict under a rule |
| `timeline` | `timeline` | 3 to 6 steps; date 16, label 40, detail 80 | dates above a line with a dot per step, labels (3 lines) and details below, centred |
| `agenda` | `agenda: { items, current? }` | 1 to 6 items of 80 characters | a numbered marker per row; the current one filled with the accent and set bold |
| `closing` | `closing: { line, nextSteps?, contact? }` | line 100, 1 to 3 steps of 120, contact 100 | the closing line at the title size, next steps as bullets, the contact at the bottom |

Charts also take `stacked-bar` (the axis holds each label's positive and negative totals) and `pie` (one series, values 0 or more, at most 6 slices; wedges are `polygon` parts and a legend with shares; PowerPoint gets a native pie). A layout's payload is refused on any other layout. The new layouts do not draw `bullets`. Region names in findings: `figure n value`, `figure n label`, `table`, `left points`, `verdict`, `step n label`, `item n`, `closing line`, `next steps`, `contact`, and so on.

## Bullets

`bullets` draws designed rows (`BULLET_ROWS`): a numbered marker per row, the first row the lead (larger, in the headline face, emphasised), a colour band on the left edge (not in minimal). Bold styles fill the rows (lead on the accent, the rest in alternating tints; playful chips cycle the series colours), editorial sets serif numerals on rules with the lead in a tinted panel, minimal keeps hairlines and an accent bar on the lead. Rows take the height their text needs and grow while there is room (measured in bold, so runs never re-wrap past a frame); when the text does not fit at the base size (body + 1), rows shrink in proportion and each overflowing row is a `bullet n` finding.

## A deck with its own Sources slide

`layoutDeck` ends every deck on generated Sources pages. With `options.sourcesPages: 'unless-own'` it leaves them out when the deck has a slide with id `sources` that names, in its body or speaker notes, the title of every source the other slides cite (`ownSources.ts`; a title over 120 characters is named by its first 120). `optionalSource` exempts sources it need not name. If one is missing, the pages are added. A generated page never repeats the id of a slide: it takes the lowest free `sources-N`.

## Capacity

`slideCapacity(layout, theme, fonts)` reports, per text region of a layout and for its worst case (four figures, six steps, a comparison with a verdict), the lines it holds, the one-line items of a list (gaps counted) and the characters of ordinary prose per line (`CAPACITY_SAMPLE`'s mean advance). It reads the same geometry and rules as the layouts, and tests hold it to them (the reported items fit; one more overflows). It is advice for a prompt: the stored-deck caps are unchanged (8 bullets of 200 characters still validate and still overflow), and `layoutDeck`'s findings remain the measured truth.

## Editable regions

Every element that paints a spec field carries `bind: { path, kind }`; a list element (bullets, a column's points, a figure's label and context) binds each paragraph instead, and a bound table yields one region per cell. Decorative shapes carry none, the decoration's elements bind to `decoration`, and the Sources slide has none. `editableRegions(scene, { slide, spec, pad })` returns one `{ path, kind, box, value, text }` per field in reading order, boxes in stage points padded by 4; `text` (text fields only) is the painted style, `RegionTextStyle`, so an in-place editor can match the slide. `graphicSvg(name, colors)` and `iconSvg(name)` return standalone SVG strings for picker tiles. Paths follow the grammar in `regions.ts` (`title`, `bullets[2]`, `items[1].icon`, `matrix.quadrants[3].text`, `deck.subtitle`); `EDITABLE_PATHS` lists each layout's, and `getAtPath`, `setAtPath` and `setInDeck` read and write them.

## Adding a layout

1. Add the layout name and payload to `DeckSpec` and its validator.
2. Write one `LayoutFn` in `layouts.ts`: start from `furniture(ctx, slide, 'content')`, build elements from regions in `GEOMETRY`, take sizes from `ctx.deckTheme.typeScale` and colours from `ctx.theme`, set text with `setText`, `fitTitle` or `fitBody`, and report anything that does not fit with `reportOverflow`.
3. Add its regions to `slideCapacity` (`capacity.ts`), bind every element that shows spec content, and list its paths in `EDITABLE_PATHS` (`regions.ts`).
4. Add a slide using it to the test fixtures; the region and determinism tests then cover it, and the snapshots show it. No painter changes unless the layout needs a new element kind.

## Known limits

- How PowerPoint (or Keynote, Google Slides, LibreOffice) renders the `.pptx` is not verified by any renderer: line breaks, first-baseline position, chart plot area and `normAutofit` are unchecked.
- Carlito against Calibri is unverified (Liberation Sans against Arial was measured identical).
- Measuring, pdfkit and resvg apply standard ligatures (fi, fl, tf); PowerPoint probably does not. Widths can differ by a fraction of a point on those pairs.
- Letter-spaced text (the eyebrow) extracts from the PDF with spaces between letters; pptxgenjs writes it with `kern="0"`.
- resvg kills the process when an SVG names a family it was not given; `paintPng` refuses such scenes first, but rasterising out of process is still safer.
- fontkit 3 is ES-module only: `./deck/fonts`, `./deck/paint-pdf` and `./deck/paint-png` need a Node that can `require()` ES modules (20.19+ or 22.12+).
