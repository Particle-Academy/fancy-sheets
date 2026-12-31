# Changelog

All notable changes to `@particle-academy/fancy-sheets` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **0.9.0 is missing below.** This file was last updated at 0.8.0; `git log` is
> the record for that release. Noted rather than back-filled from memory.

## [Unreleased]

## [0.18.3] - 2026-12-31

### Fixed

- Large imported workbooks convert without building an entry pair for every
  cell. Mapped fields, cell order and existing limits stay the same.
  **Consumer action:** None.

## [0.18.2] - 2026-12-31

### Fixed

- Opening a large workbook without formulas no longer repeats the formula scan
  or replaces the workbook object during recalculation. Formula results are
  unchanged. **Consumer action:** none, unless your own code calls
  `recalculateWorkbook()` and then edits what it returns: without formulas that is
  the workbook you passed in, no longer a copy, so copy it before you edit it.

## [0.18.1] - 2026-12-31

### Fixed

- Workbook edits could be lost when a slower, older save finished after a newer
  one. `useSheetSync` now saves one snapshot at a time and queues the latest
  edits. Pending edits are saved on unmount; a failed last save gets one more
  attempt on unmount, without automatic retries while mounted.
  **Consumer action:** None for the built-in save. A custom `transport.persist`
  must resolve or reject; give its request a time limit so a stuck save cannot
  block later edits.

### Changed

- Tests: the `spreadsheet/open-csv` and `spreadsheet/shown-number` rows of
  fancy-conformance 0.75.0 run here (dev-only). No runtime change; nothing to do.

## [0.18.0] - 2026-12-30

### Fixed

- **Formulas follow a sheet that is renamed.** They kept the old name, so
  `=Two!A1*2` became `#VALUE!` and `=SUM(Two!A1:A2)` became 0. Renaming a sheet
  changes every reference to it, in the formulas of all sheets and in what your app
  keeps on the workbook or its sheets (chart ranges, dropdown sources, defined
  names). Text in double quotes stays as it is. Nothing to do; a workbook in which a
  sheet was renamed by an earlier version still names the old one.
- **Quoted sheet names work.** `='Two'!A1*2` gave nothing and `=SUM('Two B'!A1:A3)`
  gave `#ERROR!`. A name in quotes is read now, with a doubled apostrophe as one,
  and so are names with accents or other letters, names in another letter case, and
  `$A$1`. Nothing to do.
- **A double quote inside text is written twice**, as in spreadsheet applications:
  `"say ""hi"""`. It ended the text. A backslash in text is a backslash. What to do:
  a formula that wrote a quote as a backslash and a quote needs two quotes instead.
- **Every sheet has a name of its own.** Adding a sheet takes the first free number
  (with "Sheet 1" and "Sheet 3" it added a second "Sheet 3"), renaming one to a name
  another sheet has, in any letter case, or to nothing keeps the old name and the
  editor says why, and `workbookFromRead` and `csvToWorkbook` no longer give a
  repeated or an empty name. Nothing to do.
- **A date shows in the layout of its file.** The releases of holy-sheet after 2.15
  return a `formatCode` beside `displayFormat: "date"` for a date such as
  `5 May 2024`. The grid shows the date through it, the toolbar says "Custom" for
  such a cell, and choosing another format replaces it. `CellFormat` has
  `builtinFormat` for the date that follows the settings of whoever opens the file.
  Nothing to do.

### Changed

- **BREAKING (in a minor): a reference to a sheet that is gone is `#REF!`.** A total
  of a missing sheet was 0, which looks real. Removing a sheet turns the references
  to it into `#REF!`, so a sheet added later under that name is not read by mistake.
  What to do: nothing, unless you relied on the 0. Then use
  `IFERROR(SUM(Two!A1:A2), 0)`.
- **BREAKING (in a minor): arithmetic gives the error of the cell it reads.** `=A2+1`
  with `#NAME?` in A2 gave `#VALUE!` and gives `#NAME?` now, as in spreadsheet
  applications. Joining text with `&` and comparing do the same. What to do: if you
  look for `#VALUE!` in results, look for the other errors too (`ISERROR` and
  `IFERROR` take all of them).
- **Adding, renaming and removing a sheet can be undone**, each as one step. Undoing
  an edit made before a sheet was added took that sheet along. Nothing to do.
- **BREAKING (in a minor): totals count dates.** `SUM`, `AVERAGE`, `MIN`, `MAX`,
  `COUNT`, `MEDIAN`, `PRODUCT`, the `...IF` and `...IFS` functions and the
  rounding functions take a date cell of a file as its serial number, as
  spreadsheet applications do. They passed it over, so `MAX` of a column of dates
  was 0, and `INT` of a date was `#VALUE!`. `MIN` and `MAX` of dates show as a
  date, and so does a formula that is only a reference to one. Text that only looks
  like a date is still passed over. What to do: nothing, unless a total covered a
  column with both numbers and dates and relied on the dates being left out. Point
  that formula at the numbers.

## [0.17.0] - 2026-12-30

### Fixed

- **A date with a time of day shows as the cell's format says, and formulas read
  it.** The releases of holy-sheet after 2.15 return `2024-05-05T18:00:00Z` for
  such a cell. With a date format it shows `2024-05-05`, with a date and time
  format `2024-05-05 18:00:00` rather than the raw text. `HOUR`, `MINUTE`,
  `SECOND`, `TEXT`, arithmetic and comparisons take the date cells of a file,
  where they gave `#VALUE!` or false, and `DAY` gives the same day in every time
  zone. Nothing to do.
- **Opening a workbook no longer counts as editing it.** `onChange` was called as
  soon as the component appeared, because the formulas were calculated then, so an
  app could not tell that nothing had changed, and `useSheetSync` saved every
  workbook it opened. See Changed below for what to do.
- **The keyboard keeps working after a cell is edited.** Enter, Tab and Escape in
  the cell editor left the focus on the page, so the next arrow key or typed value
  did nothing until the grid was clicked. The focus goes back to the grid. Nothing
  to do.
- **Text that begins with `=` stays text.** A text cell `"=A1"` that was opened, or
  copied and pasted, became a formula, and was then saved as one. Nothing to do.
- **Copy and paste inside the grid keeps what a cell holds.** The text `"12"` is
  pasted as text, true as true, and text with a line end in it into one cell. A
  formula is still pasted as its result. This holds within one page: text copied
  in another tab or window follows the rules of typing. Nothing to do.
- **Text pasted from a Windows program** no longer gets a carriage return at the
  end of each line, and no blank row after the last. Nothing to do.
- **Copy and paste by keyboard use the cells that are selected now.** After moving
  with the arrow keys they used the selection from before. Nothing to do.
- Ctrl+V changes nothing in a read-only grid. It wrote into the cells.
- `parseCSV` reads a quote inside a field (`5" pipe`) as a character, where it
  swallowed the fields after it, and reads files whose lines end in a lone
  carriage return. A byte order mark before a quoted first field is written back
  at the front of the file. Nothing to do.
- **Borders with a line style show.** holy-sheet returns a dashed, double or
  thicker border as `{ style, color }`, and the grid drew none of them. If you
  read `format.borderTop` and the other sides yourself, the type is now
  `CellBorder`, a color or that object: handle both.
- **`workbookFromRead` keeps the column widths of a file read by PHP** when they
  start at the first column with none left out. They were ignored. Nothing to do.
- `stringifyCSV` quotes a field that contains a carriage return. Part of such a
  field was lost when the file was read again. Nothing to do.
- **`workbookFromRead` keeps the result a file stored for a formula**, as
  `computedValue`. Code that reads or exports the workbook without calculating it
  has the result now. The grid still calculates every formula itself, and one it
  cannot compute shows its error, not the stored result. Nothing to do.
- **References through several sheets give their result.** A cell that read a
  later sheet that read a later one showed `#REF!`. Nothing to do.
- **Opening a cell and leaving it unchanged no longer changes it**, however the
  edit ends: Enter, Tab, a click elsewhere, another sheet's tab or the formula
  bar. A text cell `"007"` that was only opened became the number 7, and
  `"TRUE"`, `"1e5"`, `" 12 "` and long ids changed in the same way; true and
  false became text. Nothing is added to the undo history either, `onChange` is
  not called, and an empty cell stays absent. Nothing to do.
- **Text typed into a cell is kept when another cell is clicked** or
  `setSelection`, `navigate` or `setActiveSheet` is called. It was thrown away.
  Escape still cancels.

### Changed

- **BREAKING (in a minor): typing, pasting and `setCellValue` turn text into a
  number only when the number says the same thing.** These stay text now:
  numbers with leading zeros (`007`), with a leading plus (`+15550100`), whole
  numbers over 15 digits, `0x10`, `0b11`, `Infinity` and `1e999`. `12`, `-3.5`,
  `.5`, `1e5` and `" 12 "` still give numbers. **What to do:** nothing in most
  apps. If you pass such text to `setCellValue` and want a number, convert it
  first and pass the plain digits.
- **BREAKING (in a minor): `TRUE` and `FALSE`, in any case, give true and
  false.** They were kept as text. **What to do:** format the cell as text first
  if you want the word.
- **BREAKING (in a minor): `csvToWorkbook` keeps a field as text unless the
  number it becomes is written the same way.** Ids such as `007`, a twenty-digit
  number or `12E5` were changed by opening the file, and saving it wrote the
  changed value. `3.00` is still a number and now has `format.decimals: 2`, so it
  shows and saves as `3.00`. **What to do:** if you compute with fields such as
  `1e5`, `.5` or `+5`, convert them yourself; `SUM` and arithmetic still read
  them as numbers.
- `workbookToCSV` writes true and false as `TRUE` and `FALSE`, as the grid and
  holy-sheet do, and very large and very small numbers in full rather than with
  an exponent. Nothing to do unless you look for `true` in the text.
- **BREAKING (in a minor): a cell that holds text goes on holding text.** In a
  cell formatted as text everything stays as typed, a formula too, as in Excel.
  So it does in a cell that already held a number or a formula as text: `"007"`
  edited to `0078` is still text. **What to do:** to enter a number or a formula
  into such a cell, clear it first, or change its format from text. The same goes
  for `setCellValue`.
- **BREAKING (in a minor): `onChange` is called for edits only**: not when the
  workbook opens, nor when another sheet is shown. **What to do:** nothing if you
  use it to save or to mark a file as changed. If you took the calculated results
  from the first call, call `recalculateWorkbook(data)` yourself. If you read
  `activeSheetId` from your own copy, for example to export the sheet on screen,
  take it from `useSpreadsheet().workbook`: your copy has it after the next edit.
  When you change cells in `data`, the grid stays on the sheet the person is
  looking at; pass the same `sheets` with another `activeSheetId` to move it.
- A paste is one undo step, where it was one for each cell. Nothing to do.
- **`setCellValue` with the text a cell already shows in the editor does
  nothing.** It used to add an undo step. Nothing to do.

## [0.16.0] - 2026-12-30

### Added

- **A cell can be shown by a number-format code: `format.formatCode`.** It is what
  holy-sheet's `read()` returns, from the release after 2.15.0, for a format in a
  file that no `displayFormat` describes, such as `[$NZ$-1409]#,##0.00` or `0.000 "kg"`. It is used when the
  cell has no `displayFormat`; setting one replaces it. The toolbar shows such a
  cell as "Custom", and its decimal buttons change the code. A code this package
  cannot render (fractions, elapsed time, conditions) shows the plain value.
  Nothing to do.

### Changed

- **BREAKING (in a minor): `workbookFromRead` shows an amount whose currency the
  file reader could not name as a number, not as US dollars.** A read cell with
  `displayFormat: "currency"` and no `currency` now arrives with
  `displayFormat: "number"` and the same decimal places. holy-sheet up to 2.15.0
  names only USD, EUR, GBP, JPY, INR and KRW, so an amount in New Zealand
  dollars, for example, shows as a plain number until the holy-sheet release
  after it, which keeps the name. Such a file saved again has a plain number
  format there, not a dollar one. **What to do:** nothing for files. If you pass a
  schema of your own through `workbookFromRead` and mean dollars, say
  `currency: "USD"`. A cell you build yourself still defaults to USD.
- The currency choice in the toolbar shows the sign of the cell's own currency,
  not always `$`. Nothing to do.

### Fixed

- `TEXT()` and formatted cells show the sign in a bracketed currency such as
  `[$€-407]`, which was dropped.

## [0.15.0] - 2026-12-25

### Changed

- **Colours read the kit-wide `--fancy-*` tokens.** The Tailwind palette classes in this package now read react-fancy's semantic roles (`--fancy-text-muted`, `--fancy-border-dark`, ...) or its `--fancy-p-*` primitives, and fall back to the colour they painted before. The scrollbar thumb follows them as well. **What you have to do:** normally nothing. With no token set, the only colours that change are the ones listed under Fixed. If your app already sets `--fancy-*` tokens for react-fancy, this package now follows them too, so look at it once after upgrading. Surfaces and the text on them move together, light and dark: cells, the cell editor, the formula bar, sheet tabs, comments and the full-screen background read `--fancy-surface` and the text tokens. **What stays fixed, because it is document content:** a cell's own fill and text colour, the text chosen to read on that fill, and comment and highlight colours.
- **CI: the lab-certificate gate verifies against the lab's rotated key list.**
  The lab's first signing key is retired: certificates it already issued still
  verify, and nothing new it signs ever can. Consumers do nothing.
- Rebranded the display name to Fancy Dev Kit (README and package description). Package names, the npm scope, URLs and the `fancy-ui` MCP id are unchanged.
- **Docs:** `AGENTS.md` added: the guide to using this package (install, its entries on the Fancy MCP catalog server, API essentials, traps), and it ships in the package. `CONTRIBUTING.md` added for the contributor notes, with `CLAUDE.md` as a symlink to it. The README points to the MCP server and to `AGENTS.md`. No code changed; nothing to do.
- CI: re-pin org third-party allowlist to 2614224

### Fixed

- **Faint text in the sheet tabs and headers meets 4.5:1.** Nothing to do. In light mode the add-sheet and delete-sheet buttons go from zinc-400 (2.5:1) to zinc-500 (4.6:1), and a tab you point at that is not active goes from zinc-500 (4.4:1) to zinc-600 (7:1). In dark mode a column or row header you point at goes from zinc-400 (4:1) to zinc-300 (7:1).

### Security

- Patch the cross-spawn development dependency tree for GHSA-ghv9-86vm-4v8m on Windows; the published package is unchanged.
- Patch the Vite development dependency tree for GHSA-p4f5-76q4-ffq7; dev-server only; the published package is unchanged.
- Patch the parse5, semver and zod development dependencies; the published package is unchanged.

## [0.14.0] - 2026-11-13

### Changed

- **Releases need a lab-run certificate.** `publish.yml` gains a read-only
  `lab-certificate` job that every publishing job needs: a tag is published only
  when the fancy-labs lab has certified that exact version and commit. Consumers
  do nothing; this changes how releases are cut, not what the package does.

### Fixed

- **The grid no longer traps keyboard focus (WCAG 2.1.2).** Tab and Shift+Tab
  on the grid were cancelled and turned into "move one cell right / left", so a
  keyboard user who tabbed into a `Spreadsheet`, `Sheet` or `WorkbookFileView`
  could never tab out. Following the WAI-ARIA APG data-grid pattern, the grid is
  now one tab stop: when no cell is being edited, Tab / Shift+Tab move focus out
  of it, and the arrow keys move between cells as before. While a cell is being
  edited, Tab still commits the edit, unchanged.
  **Behaviour change:** Tab no longer moves the active cell. Use the arrow keys
  (Shift+arrows still extend the selection). Nothing to do unless your users
  relied on Tab to step across cells.
- **The grid and the formula bar show a focus ring.** `[data-fancy-sheets-grid]`
  was `focus:outline-none` and the formula bar input `outline-none`, each with
  nothing in its place. Both now carry the kit ring (`focus-visible:ring-2
  ring-inset`, `--fancy-focus` / `--fancy-focus-dark`) on the focused element
  itself. Consumers do nothing.
- **The decimal-places buttons' names contain the text they show** (WCAG 2.5.3,
  axe `label-content-name-mismatch`, serious, still flagged at 768 and 1280 px
  in fancy-labs run 651). Marking the `.0` / `.00` glyphs `aria-hidden` did not
  clear it: axe compares the text a sighted user sees, whatever its ARIA state.
  The names are now "Decrease decimal places, .0 (currently N)" and "Increase
  decimal places, .00 (currently N)"; the tooltips are unchanged. **If a test
  or agent matched the old name exactly**, match the prefix
  `Decrease decimal places` / `Increase decimal places` instead.
- **The grid is a grid** (axe `aria-required-parent`, critical, lab run 601,
  K29). Every cell was `role="gridcell"` with no row or grid above it, so a
  screen reader met thousands of loose cells and no table. `[data-fancy-sheets-grid]`
  is now `role="grid"`, named after the sheet, with `aria-rowcount` /
  `aria-colcount` and `aria-multiselectable`; each row is `role="row"`; the
  column letters are `columnheader`s and the row numbers `rowheader`s, and
  cells and headers carry `aria-colindex` and `aria-selected`. Nothing visual
  changes. Nothing to do on upgrade.
- **The sheet tablist holds only tabs** (axe `aria-required-children`,
  critical). The add and delete buttons sat inside `role="tablist"`. The
  tablist is now an inner `[data-fancy-sheets-tablist]` inside the
  `[data-fancy-sheets-tabs]` bar, and the add and delete controls are its
  siblings in the bar. **Visible change:** the delete control for the active
  sheet now sits after the tabs, beside "Add sheet", instead of beside its tab
  (it carries `[data-fancy-sheets-delete-sheet="<id>"]`). If you selected the
  tablist as `[data-fancy-sheets-tabs][role="tablist"]`, use
  `[data-fancy-sheets-tabs] [role="tablist"]`; `[data-fancy-sheets-tabs] button`
  still finds the controls.
- **Row numbers and column letters are readable** (axe `color-contrast`,
  4.39:1). They were `text-zinc-500` on the `zinc-100` header; now
  `text-zinc-600`. Dark mode is unchanged.
- **The decimal-places buttons' visible glyphs no longer contradict their
  names** (axe `label-content-name-mismatch`). The ".0 ←" / ".00 →" glyphs are
  `aria-hidden`, so the name is the `aria-label` alone.

## [0.13.1] - 2026-11-01

### Changed

- **The `@particle-academy/react-fancy` peer range now also accepts 6.x** (`>=5.61.1 <6.0.0` to `>=5.61.1 <7.0.0`). react-fancy 6.0.0 makes `Button` default to `type="button"` instead of submitting an enclosing form (Change Council CC-fancy-0003). Audited for that: every toolbar `Button` already passes `type="button"` and there is no form, so nothing changes on 6. No `Button` needed `type="submit"` and no `PromptInput` is used, so the package behaves the same on 5 and 6. The devDependency moved to `^6.0.0`, so this package's own suite, typecheck and build now run against 6. Widening only adds candidates, so the react-fancy you already have still resolves. **Consumer action:** none on react-fancy 5; on react-fancy 6 it works as-is.

## [0.13.0] - 2026-10-26

### Added

- **Full screen, built in.** `SheetWorkbook` and `Spreadsheet` take
  `fullScreen` / `defaultFullScreen` / `onFullScreenChange` / `fullScreenMode`,
  the same names as react-fancy's `Editor`, and the default toolbar has a
  toggle at its trailing edge (the new `"fullScreen"` `ToolbarButton` group).
  It is react-fancy's `useFullScreen`, not a copy of it: the workbook covers
  the viewport in place, in the browser's top layer, so an ancestor with a
  `transform` cannot trap it; scroll is locked, focus comes back on exit, and
  the context menu stays visible. The grid takes the remaining height, so more
  rows and columns show. Asked for by MOIC. **Nothing to do** unless you pass
  an explicit `toolbarButtons` list and want the toggle: add `"fullScreen"`.
- `useSpreadsheet()` returns `fullScreen` and `setFullScreen`, so custom chrome
  and agents can drive it, and `<Spreadsheet.FullScreenToggle />` is the toggle
  for custom toolbars.

### Fixed

- An Escape that cancels a sheet rename now calls `preventDefault`, so it no
  longer also leaves full screen. One Escape, one step back. The cell editor
  already did this; a comment there now says it is load-bearing.
- **Typing on a selected cell no longer doubles the first character.** In a
  real browser, typing "zz" into a cell gave "zzz". The key that starts the
  edit seeds the editor, and the editor took focus before the browser's own
  insertion ran, so the same key landed twice. That key is now cancelled. This
  happened inside and outside full screen; nothing to do but upgrade.

### Changed

- **The `@particle-academy/react-fancy` peer floor moved from 5.47.0 to
  5.61.1** (`>=5.61.1 <6.0.0`), because full screen uses `useFullScreen`,
  `FullScreenProvider` and `FullScreen.Toggle`. They arrived in 5.61.0, and
  5.61.1 lifts the overlay into the top layer, without which a workbook inside
  a transformed ancestor (an animated tab panel, a centred dialog) goes "full
  screen" inside that ancestor's box only. If your app is on an older 5.x,
  update react-fancy along with this package. 5.61.1 adds no third-party
  dependency over 5.49.0. Dev pin is now `^5.61.1`.

### Security

- Update Vitest to 4.1.12 and patch the transitive undici development dependency for security fixes; dev toolchain only, nothing to do.

- **Dev toolchain only — no runtime change, nothing for consumers to do.** The
  lockfile now resolves `vite` 8.3.5 (was 8.3.0), whose bundled
  `launch-editor` fixes GHSA-587h-7wmj-h5pm (HIGH, `fs.existsSync()` check
  bypassable on Windows), GHSA-698v-4r3x-3vcv (`escapeCmdArgs()` omits `%`
  escaping on Windows) and GHSA-r825-w8mm-5pxw (editor CLI flag
  misinterpretation). `vite` is only reached through the test/dev toolchain
  and the published package does not ship our lockfile, so the exposure was
  this repo's own dev server.

## [0.12.0] - 2026-10-19

### Added

- **`WorkbookFileView`**: an .xlsx in fancy-code's `FileViewer`. Register it
  once at app start, `registerOfficeViewer("xlsx", WorkbookFileView, { read:
  (b) => new XlsxReader().describe(b) })`, and `FileViewer` shows the workbook
  read-only in the `FauxClient` frame (zoom and full screen on hover), with its
  sheet tabs, from the workbook your server read (preferred) or by reading the
  file in the browser. A document that is not a workbook says so.
- **`workbookFromRead(read)`**: holy-sheet's read schema (PHP or JS) to
  `WorkbookData`, carrying every cell field (value, formula, format, comment)
  and the layout. It lived in an app, so every other app showing a read
  workbook had to write it again.

### Changed

- **Requires react-fancy 5.47.0 or later** (peer `>=5.47.0 <6.0.0`, was `>=2`),
  for the frame.

### Fixed

- **`CHANGELOG.md` is now in the published tarball.** `files` did not whitelist it, so npm never shipped it — and this package puts breaking changes in MINOR releases and tells you in the README to read the entry before taking one. The instruction existed for the author, who has the file, and not for the consumer, who is the only one being instructed. Nothing for you to do; the file simply arrives from this release on.

### Security

- `source-map-js` is pinned forward to `^1.2.2` via `overrides`. Versions up to
  1.2.1 allow an event-loop denial of service through indexed source-map section
  offsets, and it arrives here transitively through the build toolchain.
  **Nothing for a consumer to do, and no runtime change**: an npm package does
  not ship a lockfile, so this governs builds OF this repo, not anything
  installed FROM it. Recorded rather than left silent because the override it
  sits beside — `shell-quote` `^1.9.0`, added for an earlier advisory — was
  carried with no note of why, and had drifted back inside the vulnerable range
  before anyone looked.

## [0.11.0] — 2026-09-13

> Pre-1.0: a breaking change lands in a MINOR release. Each one below says what to do.

### Fixed

- **A formatted number now displays as a spreadsheet application displays it.** Each `displayFormat` renders through the format code holy-sheet writes into an `.xlsx` for the same format, so the grid and the exported file agree. Against LibreOffice 26.2, the previous display got 91 of 160 formatted cells wrong:
  - `currency` was always `$`, ignored the cell's currency and had no thousands separator: `1250000.5` showed `$1250000.50` for a cell the file formats as `€1,250,000.50`.
  - Rounding went through `toFixed`, so `1.005` at two places showed `1.00`. It is now half away from zero on the decimal value (`1.01`).
  - A negative that rounds to zero showed `-0.00` under a single-section format.
- **`TEXT()` understands format codes.** It knew `%` and a decimal point and returned 351 of 427 probed results differently from LibreOffice. It now handles digit placeholders (`0 # ?`), grouping and scaling commas, `%`, scientific notation, quoted and escaped text, positive/negative/zero sections, and date and time codes (`yyyy-mm-dd`, `mmmm d, yyyy`, `dddd`, `h:mm AM/PM`, `hh:mm:ss`). A date past 9999-12-31 is `#VALUE!`. Fractions (`# ?/?`) and elapsed time (`[h]`) are not supported.
- **Dates no longer depend on the browser's time zone.** Serial dates were computed in local time against a local 1899 epoch:
  - In America/Chicago in summer, and in Asia/Kolkata all year, `DATE(2023,7,16)` returned 45122 instead of 45123.
  - In Pacific/Apia every date cell showed the next day.
  - `DAY("2026-01-15")`, the string holy-sheet reads a date cell back as, was 14 in America/Chicago.

  Every date function and the date display now use the calendar date; only `TODAY()` and `NOW()` read the local clock.
- **`HOUR`, `MINUTE` and `SECOND` no longer truncate binary error**: `MINUTE(2.675)` is 12, not 11.
- **`EDATE` clamps to the end of a shorter month**: Jan 31 + 1 month is Feb 28, not Mar 3.
- **`DATEDIF` counts complete months and years**: Jan 31 to Feb 1 is 0 months, not 1.
- **`WEEKDAY` return type 3 counts from Monday** (0 = Monday), as documented. Types 11–17 are supported; any other type is `#NUM!`.

### Added

- `CellFormat.currency`: an ISO 4217 code for `currency` display, default `USD`. The symbols are holy-sheet's, so a workbook holy-sheet reads back keeps its currency.
- `formatCellValue(value, cell)`, `displayFormatCode(format)`, `defaultDecimals(displayFormat)`, `formatWithCode(value, code)` and `currencySymbol(iso)` are exported, pure and React-free, for rendering a cell's text outside the grid.

### Changed

- **BREAKING: `displayFormat: "number"` without `decimals` shows 0 places, grouped** (`1234.567` shows `1,235`). It used to show the raw value, while holy-sheet wrote the same cell into a file as `#,##0`. **What to do:** if you want places, set `decimals`. If you want the raw value, use `displayFormat: "auto"`.
- The toolbar's decimal-places stepper counts from the places a format shows by default (2 for currency, 1 for a percentage) rather than from the raw value's digits.

Every expectation behind these fixes was produced by LibreOffice, not written from memory: `scripts/libreoffice-goldens/build.mjs` writes the cases through holy-sheet, LibreOffice displays or computes them, and the tests compare against `tests/fixtures/libreoffice/`. The exceptions are `A/P`, where the case follows the code as Microsoft documents (LibreOffice always writes lower case), and `DATE(23,1,1)`, which stays 1923 (Excel's rule and this package's behaviour until now) where LibreOffice windows it to 2023.

## [0.10.0] — 2026-08-07

### Changed

- **BREAKING — Node 22 is now declared as the floor.** `engines.node` is `>=22`, where this package previously declared **nothing at all**.

  Declaring nothing was not the same as supporting old Node: a consumer on 18 installed cleanly and found out at runtime.

  **What you must do:** on Node 22 or newer, nothing. Note npm only *warns* on an `engines` mismatch while **pnpm fails the install**, so this surfaces differently depending on your package manager. Node 18 is end-of-life and 20 is maintenance-only.

- **BREAKING — React 18 is no longer supported.** `peerDependencies.react` / `react-dom` are now `^19.0.0`.

  **What you must do:** on React 19, nothing. On React 18, stay on the previous release, or upgrade your app to 19 first.

  React 18 support was a claim nothing tested — every build and test in this package ran against 19, so the 18 half of the old range was never executed. An untested compatibility claim is worse than an absent one, because it reads as support.

### Why

These are the kit 0.5 platform floors, applied across every package at once so a consumer never has to resolve a mix. **No API changed, nothing was removed, nothing was renamed** — only what the package requires.

## [0.9.3] — 2026-07-27

### Security

- **esbuild forced to >= 0.28.1** ([GHSA-g7r4-m6w7-qqqr] — arbitrary file read
  via the esbuild dev server on Windows, low severity). esbuild reaches this
  repo only as a build-time transitive of `tsup` and `vitest`, both
  devDependencies, so **nothing shipped in the published package was affected
  and no consumer was ever exposed** — this closes the alert on the repo's own
  dev tree.

  The fix is an `overrides` entry rather than a dependency bump because there is
  nothing to bump to: `tsup@8.5.1` (latest) ranges `esbuild: ^0.27.0`, and no
  patched 0.27.x exists — the fix first shipped in esbuild 0.28.1. The override
  installs the *patched* esbuild, it does not suppress the finding. **Remove it
  once tsup ships an esbuild >= 0.28.1 range.**

### Consumers

- **Nothing to do.** The change is devDependency-tree only; the published
  `dist/` is byte-identical in behaviour to 0.9.2.

## [0.9.2] — 2026-07-27

### Fixed

- **The format picker stretched across the whole toolbar.** react-fancy's
  `<Select>` is full-width by default; the bare `<select>` it replaced in 0.9.1
  was `h-6` and content-sized. Constrained to `w-36`. Caught by looking at the
  rendered toolbar — the six new tests assert names and roles, and none of them
  can see a control that is too wide.

## [0.9.1] — 2026-07-27

### Fixed

- **Nothing in the toolbar or the sheet tabs had an accessible name.** Every
  toolbar button contains a bare `<svg>` and carried only a `title`, which is
  not a reliable accessible name — so a screen reader announced eleven controls
  as "button". The **format picker was a `<select>` with no label of any kind**,
  and the formula bar — the most-used control in the component — had none either.

- **The sheet tabs were a row of plain buttons with no tab semantics**, so
  nothing announced which sheet was active. They are now a `role="tablist"` of
  `role="tab"` with `aria-selected`, and each carries a `data-fancy-sheet-tab`
  handle keyed by sheet id — the stable identity the Human+ contract asks for,
  so an agent switches sheets by id rather than by counting DOM children.

  **Nothing to do.** No prop changed; controls gained attributes.

### Changed

- **Toolbar buttons are `<Button variant="ghost" size="xs">` from react-fancy.**
  The hand-written `btnClass` spelled out — padding, hover, disabled fade —
  exactly what react-fancy's ghost variant already provides, so the swap is
  dimensionally identical on a dense, size-sensitive toolbar and picks up the
  shared focus ring. react-fancy was already a required peer; this package had
  been importing it only for the `cn` helper.

  The **grid is deliberately untouched**. A spreadsheet cell is not a
  react-fancy primitive, and hand-rolling it is correct — only the chrome was
  ever a candidate.

### Added

- **jsdom, a vitest config, and the package's first component tests.** There was
  one suite — pure logic, in `src/hooks/` — and no jsdom at all, so not one of
  the 12 React components could be rendered and inspected. That is how an
  unlabelled format picker went unnoticed. Six new tests; all six fail against
  the previous code, and one of them caught two freeze buttons this change had
  missed.

## [0.8.0] — 2026-06-07

Expose the formula engine for headless / Node use, and document the patterns
external consumers most need. ([#2](https://github.com/Particle-Academy/fancy-sheets/issues/2))

### Added
- **Headless formula engine exports** — the recalculation and formula functions
  are now exported from the package entry as pure, React-free, Node-safe
  functions:
  - `recalculateWorkbook(workbook): WorkbookData`
  - `recalculateSheet(sheet, allSheets?): SheetData`
  - `lexFormula(input): FormulaToken[]`
  - `parseFormula(tokens): FormulaASTNode`
  - `evaluateAST(node, getCellValue, getRangeValues, ctx?): CellValue`
  - plus the supporting types `FormulaToken`, `FormulaTokenType`, `FormulaASTNode`,
    `CellValueGetter`, `RangeValueGetter`, `SheetCellValueGetter`,
    `SheetRangeValueGetter`, `EvaluatorContext`.
- **Recipe docs** — `docs/recipes/`: `headless-recalc.md`, `external-state-sync.md`,
  `custom-functions.md`, `csv-roundtrip.md`.

### Changed
- `recalculateWorkbook` / `recalculateSheet` were extracted from
  `hooks/use-spreadsheet-store.ts` into a new pure module `engine/recalc.ts`. The
  React store imports them from there; behavior is identical. This is what makes
  them importable in Node without pulling in React.

### Compatibility
- No breaking changes — additive exports only. Still zero third-party runtime deps.

## [0.7.6] — earlier

Fix: an externally-replaced `data` prop now recalculates formulas correctly
(`SET_WORKBOOK` runs the recalc pass). See [#1](https://github.com/Particle-Academy/fancy-sheets/issues/1).

[GHSA-g7r4-m6w7-qqqr]: https://github.com/advisories/GHSA-g7r4-m6w7-qqqr
