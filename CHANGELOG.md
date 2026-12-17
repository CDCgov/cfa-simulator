# Changelog

All notable changes to this project are documented here. Generated from conventional commits.
## [0.17.7] - 2026-12-17

### Bug Fixes

- **charts:** Correct ChartFacets zoom, menus, exports and text layout

### Features

- **charts:** Add ChartFacets for small multiples
- **charts:** Add y tick labels above the grid lines
- **charts:** Support y tick labels above the grid lines in BarChart
- **charts:** Share one legend across ChartFacets panels
- **charts:** Add a title, note, menu and export to ChartFacets
- **charts:** Support BarChart in ChartFacets
- **components:** Add compact to ToggleGroup, Checkbox and Toggle
- **charts:** Draw faceted Vega-Lite specs with ChartFacets
- **components:** Add compact to SelectBox
- **charts:** Add a controls slot to LineChart and ChartFacets
- **charts:** Add the controls slot to bar charts, heatmaps and maps

## [0.17.6] - 2026-12-16

### Bug Fixes

- **charts:** Match LineChart hover dot to dot size, shape and fill

### Chores

- Add headroom to bundle size limits

### Features

- **charts:** Add subtitle and note with expanded-only visibility
- **charts:** Add hatched fills to ChoroplethMap
- **charts:** Add points and annotations to ChoroplethMap
- **charts:** Add index data attributes to LineChart marks
- **components:** Step date picker fields with the arrow keys

## [0.17.5] - 2026-12-12

### Features

- **charts:** Add annotation verticalAlign and fix pointer aim and gaps
- **charts:** Add drag clearance under marker labels

### Refactor

- Trim bundle sizes, deduplicate code, and remove dead code

### Tests

- **cli:** Wait for stderr lines in serve tests

## [0.17.4] - 2026-12-09

### Features

- **components:** Add option groups to SelectBox
- **charts:** Expand in a modal dialog and add labels to map exports
- **charts:** Add show-title and show-legend for expanded-only parts

## [0.17.3] - 2026-12-07

### Features

- **charts:** Set export size and export from the fullscreen view
- **components:** Add NumberInput bands with a per-handle band tooltip

## [0.17.2] - 2026-12-06

### Features

- **charts:** Add box plots to BarChart
- **charts:** Add dot shapes and translate Vega-Lite shape

## [0.17.1] - 2026-12-05

### Features

- **components:** Add duration field to DateRangePicker
- **charts:** Add keyboard access and non-color series encodings (#120)

## [0.17.0] - 2026-11-26

### Bug Fixes

- **charts:** Stop the ResizeObserver loop error when a chart resizes
- **components:** Show keyboard focus on a pressed primary ToggleGroup item
- **components:** Tighten the space under the sidebar header

### Features

- **components:** Make ToggleGroup borderless, add borders prop

### Tests

- **cfasim-ui:** Reduce and consolidate unit and e2e tests

## [0.16.1] - 2026-11-25

### Bug Fixes

- **charts:** Fit long category labels on horizontal bars (#117)

### Chores

- Upgrade dependencies and raise the Rust floor to 1.90 (#118)

### Features

- **components:** Add a right sidebar to SidebarLayout (#119)

## [0.16.0] - 2026-11-21

### Bug Fixes

- **cli:** Ignore target and wasm build output in the ixa template

### Features

- Add export! for wasm functions
- **cli:** Build the ixa template on ixa 5 and core_epi
- **cli:** Put the template title in the sidebar header

## [0.15.7] - 2026-11-19

### Bug Fixes

- **charts:** Keep CSV column headers unique, non-blank and escaped

### Features

- **charts:** Use series legends as LineChart CSV headers
- **components:** Add Tabs and make SidebarLayout tabs mobile friendly

## [0.15.6] - 2026-11-16

### Bug Fixes

- **charts:** Drop undefined theme tokens from the default colors

### Features

- **charts:** Add Heatmap minCellWidth, missingLabel and aria labels
- **components:** Add required to ToggleGroup to keep a selection
- **shared:** Add a missing option to formatNumber
- **charts:** Add DataTable missingLabel and allow null cells
- **charts:** Address LineChart area sections by x value
- **charts:** Add min and max bounds to LineChart markers
- **components:** Allow an empty-string option value in SelectBox
- **charts:** Add provideChartDefaults for app-wide chart props

### Refactor

- **cli:** Pass typed arrays straight to LineChart in templates

### Tests

- **components:** Cover ToggleGroup required in the docs e2e

## [0.15.5] - 2026-11-10

### Bug Fixes

- **theme:** Apply the stored color scheme before first paint

### Features

- **charts:** Add Heatmap chart and Vega-Lite rect translation
- **charts:** Add LineChart xMax and xMin limits for explicit and date x

### Tests

- Drop fixed sleeps from map unit tests and the CLI e2e

## [0.15.4] - 2026-11-08

## [0.15.3] - 2026-11-08

### Features

- **components:** Persist LightDarkToggle color scheme and add auto mode
- **components:** Add Checkbox, TextArea, RadioGroup and FileInput

### Tests

- **charts,components:** Wait for web fonts before raw-coordinate drags
- **charts:** Shrink the county fixture in ChoroplethMap unit tests
- **components:** Measure the compact PriorInput layout in one pass

## [0.15.2] - 2026-11-07

### Bug Fixes

- **components:** Keep light-dark() native in the built CSS
- **charts:** Handle narrowed chart menus and defer the copy items
- **charts:** Handle empty menus and label single menu buttons

### Performance

- **charts:** Check clipboard support inside ChartMenu

### Tests

- **charts:** Remove the slow borders fallback test

## [0.15.1] - 2026-11-07

### Bug Fixes

- **components:** Print the active SidebarLayout content

### Features

- **charts:** Add copy SVG and copy PNG to the chart menu
- **components:** Add Button's variants to ToggleGroup

### Tests

- **cli:** Retry deleting the run dir in the deleted-run serve test

## [0.15.0] - 2026-11-05

### Features

- **charts:** Take the HSA mapping as a ChoroplethMap prop

### Performance

- **charts:** Route the Albers USA projections instead of multiplexing

## [0.14.2] - 2026-11-05

### Features

- **charts:** Draw dots in legend swatches for dotted series
- **charts:** Add continuous color scales and groupSeries
- **wasm,pyodide:** Rebuild the model and reload on source changes in dev
- **charts:** Add legendPosition to place the legend below the plot
- **charts:** Add legendLayout for grid legends
- **charts:** Add legendHighlight to fade other series on legend hover
- **charts:** Add isolate legend toggle and legend-click events

### Tests

- **charts:** Re-hover the tooltip when a layout shift hides it

## [0.14.1] - 2026-10-31

### Bug Fixes

- **cli:** Run e2e wasm-pack builds sequentially to avoid install race
- **components:** Drop hardcoded icon count from Icon e2e
- **components:** Re-hover in List e2e until the actions show
- **components:** Stop slider clicks opening the hint tooltip
- **components:** Render FieldLabel as a span without a for target

### Features

- **components:** Avoid NumberInput slider label collisions
- **components:** Add a compact PriorInput layout

### Refactor

- **charts:** Extract ChoroplethMap decor mesh filtering to bordersMesh

## [0.14.0] - 2026-10-31

### Bug Fixes

- **theme:** Wrap only shadow colors in light-dark() so shadows render

### Features

- **components:** Size SidebarLayout header controls to its toggles
- **components:** Add header slots to SidebarLayout and a neutral Button
- **components:** Add List and Menu components
- **components:** Add restart_alt to the default icon set
- **components:** Add handleColors to NumberInput slider

### Refactor

- **components:** Share field box and collapsible styles

## [0.13.1] - 2026-10-28

### Bug Fixes

- **charts:** Keep the tooltip up over a marker's line
- **charts:** Let ChoroplethMap's tooltip follow a slot added or dropped at runtime
- **charts:** Give the tooltip a text color beside its background

### Documentation

- **charts:** Add a reference lines example to the LineChart docs

## [0.13.0] - 2026-10-25

### Bug Fixes

- **ci:** Resolve workspace packages to source via a custom export condition
- **charts:** Scroll DataTable horizontally instead of overflowing narrow containers
- **charts:** Keep the default series colors distinct under the theme
- **charts:** Keep the map tooltip open when unrelated elements scroll

### Chores

- Raise components JS and CSS bundle size limits
- Tighten bundle-size limits and count eager chunks by reachability
- **deps:** Bump vite, vitest, happy-dom, vue and others for security fixes

### Documentation

- **charts:** Group LineChart and BarChart examples and tidy their pages

### Features

- **ui:** Draw a dotted line through NumberInput's disabled slider ranges
- **charts:** Name default tooltip rows and add ChartTooltipContent
- **charts:** Add sortable columns and cell templates to DataTable
- **charts:** Add striped rows option to DataTable
- **charts:** Accept any CSS length for DataTable column widths
- **ui:** Add month and year selects to the DatePicker calendar
- **ui:** Add DateRangePicker component
- **charts:** Add compact and rounded options to DataTable
- **charts:** Add a continuous x axis to BarChart with period, x2 and binValues
- **charts:** Add step and monotone line curves
- **charts:** Add a shared value scale for BarChart summary lines
- **shared:** Add d3Format and d3TimeFormat formatters
- **charts:** Add stackAreas for stacked LineChart areas
- **charts:** Add per-point dot radius, fill and opacity
- **charts:** Add sharedExtent and BarChart valueMax for shared axes
- **charts:** Add a Vega-Lite to LineChart/BarChart translator
- **charts:** Translate Vega-Lite rules, error bars, text and point channels
- **charts:** Add VegaLiteChart at the @cfasim-ui/charts/vega-lite entry

### Performance

- **charts:** Replace reka DropdownMenu in ChartMenu with a native menu button
- **ui:** Lazy-load the Hint tooltip behind an eager trigger
- **shared:** Replace sprintf-js with a built-in printf subset
- **docs:** Lazy-load ChoroplethMap demos and drop global topologies from the theme
- **charts:** Trim curve code and keep d3TimeFormat out of chart bundles

## [0.12.2] - 2026-10-23

### Bug Fixes

- **charts:** Keep marks on a zoomed chart's data boundary whole instead of clipping them

## [0.12.1] - 2026-10-22

### Bug Fixes

- **charts:** Resolve light-dark and nested var colors in exported SVG and PNG

### Chores

- Typecheck shared, wasm, pyodide, and models

### Features

- **ui:** Add disabledRanges to NumberInput slider
- **ui:** Tighten spacing between NumberInput slider and its label
- **ui:** Add maxWidth prop to SidebarLayout
- **theme:** Add alias tokens for bg, surface, text-muted, accent, and danger
- **ui:** Let SelectBox autocomplete clear via a clear button or deleting text, add required
- **ui:** Keep NumberInput's last value when a required field is cleared
- **charts:** Export chart download helpers, add svgToPngBlob and background option

## [0.12.0] - 2026-10-22

### Bug Fixes

- **charts:** Set dominant-baseline on annotation tspans so Safari hangs rotated labels
- **charts:** Keep marker touch drags alive when the finger leaves the handle

### Features

- **server:** Accumulate emitted tables across a run and finalize on return

## [0.11.0] - 2026-10-22

### Chores

- **ci:** Cache the demo models' cargo targets and run the models e2e against the built app

### Features

- **wasm:** Better handling of wasm errors

### Performance

- **ui:** Ship per-module ESM with deps external, drop vue-codemirror, add consumer-build size check

## [0.10.0] - 2026-10-20

### Bug Fixes

- **release:** Refresh and stage cfasim-model-py uv.lock on version bump

### Features

- Cfasim serve, a local task server for Python and Rust projects

## [0.9.3] - 2026-10-19

### Bug Fixes

- **charts:** Coarsen date ticks until measured labels fit

### Chores

- Raise charts JS bundle size limit to 66 KB

### Features

- **charts:** Add albersUsaTerritories projection, warn on unplaced map regions

## [0.9.2] - 2026-10-18

### Bug Fixes

- **charts:** Size marker label pills from measured text width

## [0.9.1] - 2026-10-18

### Bug Fixes

- **charts:** Keep rotated annotation text beside its rule, aim arrows along the curve, rework annotation docs
- **charts:** Start a stacked marker label's line below its text
- **charts:** Align marker labels with the line's outer edge

### Chores

- **deps:** Bump smol-toml from 1.7.0 to 1.9.0
- Raise charts JS bundle size limit to 64 KB

### Features

- **charts:** Add yMax prop to LineChart
- **charts:** Anchor LineChart tooltip to the union of series x values
- **charts:** Add blendMode, text outline, and rotate to annotations
- **charts:** Add labelBackground pill with hover state to LineChart markers
- **charts:** Show a marker's current x under its label while dragging
- **charts:** Show a dragged marker's x above the axis by default, with value styling options
- **charts:** Format marker drag readouts like date ticks and add a date-axis markers demo
- **charts:** Add snap option to LineChart markers

### Refactor

- **charts:** Share marker geometry, blend styles, and x lookups across LineChart

## [0.9.0] - 2026-10-14

### Features

- **charts:** Restyle area section labels with an extended fill and bar
- **charts:** Style grid lines with weight, color, and dash patterns

### Tests

- Speed up pre-commit and e2e suites

## [0.8.18] - 2026-10-12

### Chores

- Raise charts JS bundle size limit to 62 KB

### Features

- **components:** Add DatePicker with custom formats and model time

## [0.8.17] - 2026-10-12

### Features

- **charts:** Add interval whiskers to LineChart and BarChart

## [0.8.16] - 2026-10-12

### Bug Fixes

- **components:** Keep hide-label inputs from making the page scroll in SidebarLayout

### Chores

- Ignore wip/ scratch directory

### Features

- **charts:** Honor xTicks on a date axis and pick denser default date ticks

## [0.8.15] - 2026-10-10

### Bug Fixes

- **wasm:** Version wasm URLs so browser caches never serve a stale build

## [0.8.14] - 2026-10-09

### Features

- **charts:** Add a fixed domain to the continuous choropleth color scale

## [0.8.13] - 2026-10-09

### Features

- **charts:** Add legend toggle to LineChart and BarChart
- **charts:** Add custom geography and projection props to ChoroplethMap

## [0.8.12] - 2026-10-01

### Chores

- Raise charts JS bundle size limit to 55 KB

### Features

- **charts:** Add drag-to-zoom to LineChart and BarChart

### Tests

- **models:** Wait for map visibility before reading bounding box

## [0.8.11] - 2026-09-08

### Features

- **components:** Add multi-handle NumberInput slider with bar styles

## [0.8.10] - 2026-08-28

### Bug Fixes

- **charts:** Map the five NYC boroughs to HSA 360094

## [0.8.9] - 2026-08-19

### Chores

- **deps:** Bump vite from 5.4.21 to 8.1.5

### Features

- **charts:** Support per-stop choropleth outlines

## [0.8.8] - 2026-08-19

### Bug Fixes

- **charts:** Add support for mixed regions with county outlines

## [0.8.7] - 2026-08-19

### Bug Fixes

- **charts:** Name every map feature for assistive tech even when an interactive tooltip is set

### Features

- **charts:** Add county and HSA border overlays

## [0.8.6] - 2026-07-29

### Bug Fixes

- **charts:** Keep state labels on zoomed-in states by placing within the visible area
- **charts:** Cull and clamp overlay labels against the letterboxed fullscreen viewport

### Features

- **charts:** Add zoom-aware enlargeDc so DC is visible at the national overview
- **charts:** Enable enlargeDc by default on state-level maps

## [0.8.5] - 2026-07-29

### Chores

- Raise charts CSS size limit to 12 KB for the state-label styles

### Features

- **charts:** Add optional state-abbreviation labels to ChoroplethMap
- **charts:** Give state-label callouts coast room and simplify the label layer

### Performance

- **charts:** Cache LineChart geometry per render, share ChartTitle, memoize date formatters

## [0.8.4] - 2026-07-24

### Features

- **charts:** Add draggable vertical markers to LineChart

## [0.8.3] - 2026-07-23

### Bug Fixes

- **charts:** Support switching ChoroplethMap renderer at runtime
- **charts:** Suppress ChoroplethMap hover tooltips while a window resize settles

### Features

- **charts:** Add pre-merged us-hsa-topology export with a ChoroplethMap fast path

### Refactor

- **cfasim-ui:** Dedupe shared chart computeds, axis labels, and combobox sizing

## [0.8.2] - 2026-07-22

### Bug Fixes

- **charts:** Stop repainting every ChoroplethMap feature twice on mount
- **charts:** Repaint ChoroplethMap features only when their paint inputs actually change

## [0.8.1] - 2026-07-20

### Bug Fixes

- **cli:** Resolve local cfasim-model in e2e so releases aren't blocked by unpublished versions
- **charts:** Stop bolding capital city labels on ChoroplethMap

### Features

- **charts:** Mix geographic levels on one ChoroplethMap via data[].geoType

## [0.8.0] - 2026-07-19

### Bug Fixes

- Keep cfasim docs non-interactive for sandboxed use
- Skip update check when run via uvx
- Pin consumer pnpm version in docs e2e for corepack

### Chores

- **deps:** Upgrade dependencies and pin all versions exactly

### Features

- Bundle docs and source in ui packages, deprecate @cfasim-ui/docs
- **charts:** Add ChoroplethMap theme API with exterior outline support
- **charts:** Add marker theme keys and fix city marker styling

## [0.7.8] - 2026-07-09

### Performance

- **charts:** Cache canvas base render for smooth hover and resize

## [0.7.7] - 2026-07-07

### Bug Fixes

- **charts:** Default tooltip clamp to window and fix flipped tooltip overlap

### Features

- **charts:** Extend tightFit to national county and HSA maps
- **charts:** Add city markers overlay to ChoroplethMap
- **charts:** Add support for legend in areas

## [0.7.6] - 2026-07-05

### Bug Fixes

- **charts:** Choropleth tooltip flip/clamp on move + guard non-cancelable touchend

### Features

- **charts:** TightFit prop for ChoroplethMap to crop Alaska overhang

## [0.7.5] - 2026-07-05

### Bug Fixes

- **charts:** Release the slow-renderer fallback after fast draws
- **charts:** Resize the canvas backing store on devicePixelRatio changes

### Features

- **charts:** Canvas rendering mode for ChoroplethMap

### Performance

- **charts:** Direct canvas rendering with adaptive slow-device fallback

## [0.7.4] - 2026-07-04

### Bug Fixes

- **charts:** Register tap listeners before d3-zoom's
- **charts:** Mobile tap speed and tooltip placement under page pinch-zoom

## [0.7.3] - 2026-07-04

### Bug Fixes

- **charts:** Keep clicks and tooltips working once map zoom is active

## [0.7.2] - 2026-07-04

### Bug Fixes

- **charts:** Zoom hint halo and in-flow placement on narrow maps
- **charts:** Keep mobile fullscreen on-screen when the page is pinch-zoomed

### Features

- **charts:** Activate map pan/zoom on first zoom only
- **charts:** Taps trigger hover highlight, tooltip, and stateHover on touch

## [0.7.1] - 2026-07-04

### Features

- **charts:** Themed focus highlight color and per-item stroke/strokeWidth

## [0.7.0] - 2026-07-04

### Bug Fixes

- **charts:** Skip drawing HSA maps until the lazy module resolves
- **charts:** Align continuous-legend title with the gradient bar

### Documentation

- **charts:** Use in-place tap zoom in single-state and click-to-focus map demos

### Features

- **charts:** Rework ChoroplethMap pan/zoom into activate-to-zoom paradigm
- **charts:** Make ChoroplethMap zoom opt-in

### Performance

- **charts:** Fix ChoroplethMap pan/zoom jank in Safari

### Refactor

- Dedupe shared helpers, dead code, and template copies across ui, cli, and models
- Derive docs sidebar/registration from one component list, extract CI setup actions, share form-field internals

## [0.6.4] - 2026-07-01

### Bug Fixes

- **charts:** Put role/ariaLabel on the chart svg as role="img"

## [0.6.3] - 2026-07-01

### Bug Fixes

- **charts:** Connect annotations to the near edge of multi-line text
- **SidebarLayout:** Make hidden sidebar and expand button inert

### Features

- **charts:** Add role and ariaLabel props for screen-reader chart descriptions

## [0.6.2] - 2026-06-30

### Bug Fixes

- **charts:** Render island territories in single-state map
- **charts:** Reset pan/zoom when the state prop changes

### Features

- **charts:** Add single-state mode to ChoroplethMap
- **models:** Add state-level map example
- **charts:** Add focusZoom prop and rework the state-map demo as a drill-down
- **charts:** Add twoFingerPan option for two-finger pan/zoom on touch
- **models:** Enable pan/zoom on the national map, remove menu and title

## [0.6.1] - 2026-06-29

## [0.6.0] - 2026-06-24

### Bug Fixes

- **cfasim-ui:** Make chart fullscreen resilient to consumer CSS, add close button
- **cfasim-ui:** Let vertical swipes scroll over chart tooltips on touch
- **cfasim-ui:** Emit stateClick from touch taps on ChoroplethMap

### Chores

- **deps:** Bump tar from 0.4.45 to 0.4.46
- Raise components bundle size limits

### Features

- **cfasim-ui:** Add fontSize prop to ParamEditor
- Add outline options
- **cfasim-ui:** Add MultiSelect autocomplete component
- **cfasim-ui:** Add ButtonGroup and ToggleGroup components

## [0.5.1] - 2026-06-02

### Bug Fixes

- **cfasim-ui:** Pin rootDir so dts emits to dist root + add pre-push types check

### Tests

- **cfasim:** Link local cfasim-ui packages in init e2e instead of npm

## [0.5.0] - 2026-06-02

### Bug Fixes

- **ParamEditor:** Don't clobber uncommitted edits on parent re-render
- **cfasim:** Use engines.pnpm instead of devEngines range in template

### Chores

- Support pnpm 10 and 11, update dependencies

### Features

- Add wrap option for data table
- **Icon:** Render icons as tree-shakeable inline SVGs, drop webfont
- **Icon:** Expand default icon set, add github logo, grid docs
- **BarChart:** Add value-on-bar labels, column headers, and category alignment

### Tests

- **models:** Simplify ixa-example editor toggle test, drop keyboard interaction
- **size:** Raise components JS limit to 14 KB

## [0.4.16] - 2026-05-28

### Documentation

- **DataTable:** Add Custom CSV download example

### Features

- **charts:** Add downloadButton + DataTable downloadLink

## [0.4.15] - 2026-05-28

### Features

- **charts:** Add BarChart overlay layout and per-series blendMode
- **BarChart:** Add summaryLines overlay with own value extent

## [0.4.14] - 2026-05-28

### Features

- **BarChart:** Thin crowded non-date categorical labels

## [0.4.13] - 2026-05-26

### Features

- **useUrlParams:** Add per-path codecs for variant-shaped fields

## [0.4.12] - 2026-05-26

### Bug Fixes

- **charts:** BarChart tooltip honors dateFormat for date categories
- **docs:** Preserve subpath aliases, prune orphan generated pages

### Features

- **charts:** Multi-line titles with titleStyle (align, size, color, weight)
- **charts:** Style props for axis labels, ticks, legend, area sections, annotations
- **charts:** Date axis for LineChart and BarChart
- **useUrlParams:** Encode nested params as dotted URL keys

### Refactor

- **annotations:** Rename halo to outline, extend to pointer/rule/arrow
- **ixa-example:** Rename random_person to next_contact, trim comments
- **charts:** Lazy-load HSA mapping to shrink bundle

## [0.4.11] - 2026-05-22

### Chores

- **fetch_nssp_ed:** Trim demo data to last ~3 months

### Documentation

- **charts:** Add legend-wrapping example to LineChart docs

### Features

- **charts:** Add Expand menu item for full-window chart view
- **charts:** Add per-series showInTooltip and showInLegend flags
- **charts:** Wrap inline legend across multiple rows when items overflow
- **charts:** Add page-colored outline option to LineChart series

## [0.4.10] - 2026-05-21

### Bug Fixes

- **workers:** Surface load failures instead of hanging silently
- **workers:** Import postWithTransfer from /transfer subpath

## [0.4.9] - 2026-05-21

### Bug Fixes

- **ixa-example:** Silence dead_code warning on test-only trait method
- **shared:** Move @types/sprintf-js to dependencies

### Documentation

- **LineChart:** Add confidence band example for areas prop

## [0.4.8] - 2026-05-21

### Chores

- **deps:** Bump brace-expansion from 2.0.2 to 5.0.5

### Features

- **charts:** Add log scale to LineChart and BarChart
- **rust template:** Wire up console_error_panic_hook
- **charts:** Add NumberFormat utility and broaden formatter props
- **NumberInput:** Add NumberFormat-based format prop, deprecate sliderDisplay

### Tests

- **models:** Wait for editor content before Ctrl+S

## [0.4.7] - 2026-05-16

### Bug Fixes

- **release:** Refresh ixa-example Cargo.lock on version bump
- **charts:** Inline color/font and resolve var() in SVG/PNG export
- **charts:** Render annotation arrow inline; drop curve start nudge

## [0.4.6] - 2026-05-16

### Bug Fixes

- **SidebarLayout:** Sync active tab from route on initial load

### Chores

- **cfasim:** Refresh embedded workspace-Cargo.toml

### Features

- Add ixa template and ixa model example
- **ixa:** Progressive batching with cancellation
- **ParamEditor:** Add lazy JSON/TOML/YAML editor and ixa-example toggle (#59)
- **charts:** Annotations and shared common props/composable
- **charts:** Pin inline legend to top, annotate peak in ixa-example
- **charts:** Add rule pointers to annotations

### Refactor

- **ixa:** Pass simulate args as a JSON struct

### Tests

- **cfasim:** Pre-build wasm in init.spec to avoid dev-server timeout

## [0.4.5] - 2026-05-14

### Features

- **scaffold:** Preconnect to jsdelivr in Pyodide template
- **ChoroplethMap:** Animate Reset, preserve zoom on unfocus
- **ChoroplethMap:** DataGeoType + multi-feature focus with overlay layer

## [0.4.4] - 2026-05-14

### Bug Fixes

- **pyodide:** Clear stale wheels before each build

### Features

- **docs:** Hot-reload library source edits in vitepress dev

## [0.4.3] - 2026-05-13

### Bug Fixes

- **docs:** Force light color-scheme when VitePress is in light mode
- **charts:** Externalize d3-transition (drops ~10 KB gzip)

### Documentation

- Shorten dense map description

### Features

- **charts:** Add focus state to ChoroplethMap

## [0.4.2] - 2026-05-13

### Bug Fixes

- **charts:** Stop ChoroplethMap tooltip jumping between hover targets

### Chores

- Bump charts CSS bundle size limit to 10 KB

### Features

- **charts:** Tooltip slot for ChoroplethMap + imperative path rendering
- **charts:** Wrap title + legend in floating panel with overridable bg
- **charts:** ChoroplethMap zoom-reset button, fully fluid sizing

### Performance

- **charts:** Scale ChoroplethMap via viewBox + move legend to HTML

## [0.4.1] - 2026-05-13

### Features

- **charts:** Left-align DataTable, add fullWidth and download menu
- **charts:** Add tooltipValueFormat to LineChart, BarChart, ChoroplethMap
- **charts:** Accept ArrayLike (typed arrays) for tooltipData

## [0.4.0] - 2026-05-12

### Features

- **charts:** Add BarChart and extract shared composables
- **pyodide:** Generalize workers and add callPython

## [0.3.18] - 2026-05-12

### Features

- **components:** Add sliderDisplay prop to NumberInput

## [0.3.17] - 2026-05-12

### Bug Fixes

- **theme:** Remove body overflow hidden

### Features

- **components:** Add two-handle range slider to NumberInput

## [0.3.16] - 2026-05-12

### Chores

- **pnpm:** Silence vue-demi build-script warning

### Features

- **components:** Add Container and Grid layout components
- **models:** Add CDC theme selector and Reed-Frost intro

### Refactor

- **cfasim:** Share template files via _shared/ + minijinja

## [0.3.15] - 2026-05-08

### Bug Fixes

- **templates:** Pin pnpm version in scaffolded package.json

### Chores

- **deps:** Bump rustls-webpki from 0.103.12 to 0.103.13

### Features

- **pyodide:** Make worker packages configurable via vite plugin

## [0.3.14] - 2026-04-23

### Features

- Cfasim tools runs pnpm install and offers Playwright browsers when inside a cfasim project
- Cfasim test runs unit and e2e tests with --unit and --e2e flags
- Cfasim run starts the vite dev server

### Refactor

- Step-loop model templates; python template adds ruff
- Colocate tests with packages, drop playwright setup infra

## [0.3.13] - 2026-04-23

### Bug Fixes

- Align area section labels to start of area (#22)

### Chores

- Use install --locked for wasm-pack (#32)

### Features

- LineChart accepts typed arrays directly
- LineChart accepts x and y props for point data

### Tests

- Add unit + Playwright integration tests to scaffolding templates

## [0.3.12] - 2026-04-21

### Features

- Add cfasim docs command and @cfasim-ui/docs package

### Refactor

- Adjust template structure to include ui under interactive/

## [0.3.11] - 2026-04-21

### Bug Fixes

- Embed workspace files inside cfasim crate for cargo publish

### Documentation

- Make snippets for install easier to copy
- Adjust copy on docs homepage

## [0.3.10] - 2026-04-20

### Bug Fixes

- **cfasim:** Use tokio runtime for background update check

### Documentation

- Rewrite python guide around uvx cfasim init
- Rewrite rust guide around uvx cfasim init

### Features

- Add cfasim tools command to check system dependencies (#24)
- Host cfasim installer scripts on Pages and document in getting-started

## [0.3.9] - 2026-04-20

### Bug Fixes

- Include LICENSE and README in sdist for PyPI publish

## [0.3.8] - 2026-04-20

### Bug Fixes

- **shared:** Declare @vue/test-utils and happy-dom as devDependencies
- **pyodide:** Use uvx pip download instead of uv run pip
- Update the install message to be more generic

### Chores

- **deps:** Bump rustls-webpki from 0.103.10 to 0.103.12

### Features

- **pyodide:** Make pip command configurable via pipCommand option
- **pyodide:** Make pythonVersion configurable in vitePlugin
- **cfasim:** Add cargo-dist, PyPI wheels, and self-update
- **cfasim:** Prompt for auto-update opt-in on first permanent-install run

### Tests

- **cfasim:** Serialize settings env-var tests to prevent parallel races

## [0.3.7] - 2026-04-17

### Chores

- Prepend to CHANGELOG.md instead of regenerating

### Features

- **cfasim-ui:** Add useUrlParams composable for URL query sync
- **cfasim:** Init git repo after scaffolding
- **charts:** Add xTicks/yTicks and tick formatters to LineChart
- **shared:** Add include/ignore, async defaults, and reset options to useUrlParams

## [0.3.6] - 2026-04-17

### Bug Fixes

- **cfasim-ui:** Handle invalid and empty NumberInput values on commit
- **cfasim-ui:** Use container queries for SidebarLayout main padding

### Features

- **cfasim-ui:** Add required prop to NumberInput
- **cfasim-ui:** Support decimal places in NumberInput

### Tests

- **cfasim:** Skip cli e2e when workspace version is unpublished

## [0.3.5] - 2026-04-16

### Bug Fixes

- **charts:** Position LineChart tooltip reactively via transform
- **cfasim:** Use module_name in rust template App.vue

### Chores

- Omit CHANGELOG.md from prettier
- Run cli e2e in pre-push hook

## [0.3.4] - 2026-04-15

### Bug Fixes

- **cfasim-ui:** Ship vite plugins as .js so Node can load them

### Chores

- **deps:** Bump rand in /models/src/reed-frost/model
- **cfasim:** Ignore target/ in rust template
- Add git-cliff changelog generation to release flow

### Features

- **charts:** Add tooltipClamp option for tooltip flip/clamp boundary

## [0.3.3] - 2026-04-14

### Features

- **LineChart:** Add areaSections for labeled area highlights
- **LineChart:** Add dashed, strokeWidth, and full-height mode to areaSections
- **docs:** Show h3 headings in page outline
- **LineChart:** Add inline legend for series and area sections
- **cfasim:** Auto-version template deps and add theme/all meta export

## [0.3.2] - 2026-04-09

### Bug Fixes

- **NumberInput:** Strip invalid characters on commit

### Chores

- **deps:** Bump vite from 5.4.21 to 8.0.6

### Features

- **theme:** Add unified @cfasim-ui/theme/all entry for components and charts styles
- **components:** Add hideLabel prop for screen-reader-only labels

## [0.3.1] - 2026-04-07

### Bug Fixes

- Add missing us-atlas dep to models

### Chores

- **deps-dev:** Bump vite from 8.0.1 to 8.0.5

### Features

- **charts:** Custom CSV, filename, and download link for LineChart and DataTable

## [0.3.0] - 2026-04-05

### Bug Fixes

- Make ChoroplethMap topology a user-provided prop

### Features

- Add bundle size check for cfasim-ui packages

## [0.2.3] - 2026-04-04

### Bug Fixes

- Add json import attributes to us-atlas imports

## [0.2.2] - 2026-04-04

### Bug Fixes

- Load component CSS in docs site and fix style.css export paths

## [0.2.1] - 2026-04-04

### Bug Fixes

- Remove development export condition from published packages

### Features

- Add lineOpacity and dotOpacity to series config

## [0.2.0] - 2026-04-04

### Bug Fixes

- Prevent scrollbar shift when opening chart menu
- Cache NSSP data download in CI (once per day)

### Features

- Add dots and line visibility options to LineChart series
- Replace fetch example with NSSP ED choropleth map
- Add ChartTooltip component with LineChart integration
- Add tooltip to ChoroplethMap, optimize map interactions

## [0.1.10] - 2026-04-04

### Bug Fixes

- Build components and charts as libraries to fix barrel imports

### Chores

- Use setup-plz action for plz

## [0.1.9] - 2026-04-03

### Bug Fixes

- Prevent concurrent loadModule race in pyodide and wasm workers

### Chores

- Fix Cargo.lock not getting updated

## [0.1.8] - 2026-04-02

### Bug Fixes

- Point docs link to the correct link

### Chores

- Move docs to /docs
- **deps-dev:** Bump happy-dom from 20.8.8 to 20.8.9 (#2)
- Hoist vite
- Add vue dependencies to demos
- Update versio script with correct rust paths

### Documentation

- Add a SidebarLayout demo and docs page (#3)

### Features

- More examples to a single models site
- Add optional xGrid and yGrid props to LineChart
- **NumberInput:** Add numberType prop for integer and float modes

### Refactor

- Adopt SidebarLayout with tabs for models app

## [0.1.7] - 2026-03-27

### Chores

- Update pyodide command

## [0.1.6] - 2026-03-27

### Chores

- Add metadata to pyproject
- Release script should update python

### Refactor

- Use pypiDeps to prebuild dependencies

## [0.1.5] - 2026-03-27

### Bug Fixes

- Wasm and python paths

### Chores

- Add publish tasks for cargo
- Add python publishing
- Skip existing packages for pypi
- Add publish config to package.json
- Add crates trusted publishing
- **deps-dev:** Bump happy-dom from 20.8.4 to 20.8.8 (#1)

## [0.1.4] - 2026-03-26

### Bug Fixes

- Step should be in original units for percent

### Chores

- Update cargo lock on version script
- Add environment to github workflow
- Disable publish on tags
- Add metadata to cfasim package

### Features

- Added @cfasim-ui/cfasim-ui and new docs
- Add commas to number input

## [0.1.3] - 2026-03-25

### Chores

- Update Cargo lock
- Update version bumping to include Cargo.lock
- Add npm release action
- Add npm environment to the npm task
- Add corepack to npm publish
- Try npm for trusted publishing
- Remove pnpm from publish
- Try upgrading npm for pnpm publishing
- Enable workflow dispatch
- Corepack enable
- Set provenance globally

### Features

- Add choroplethmap
- Add county data to choropleth
- Added panning and zooming to map
- Add hsa to choroplethmap

## [0.1.2] - 2026-03-23

### Bug Fixes

- LineChart should prefix x and y ids
- Type errors
- **examples:** Fix python e2e test label and add example tests to pre-push
- **ci:** Base paths needed for wasm and pyodide assets
- Add icon font
- Cfasim should create an independent project

### Chores

- Add pre-commit hooks and formatting tasks to plz.toml
- Move plz docs test to prepush
- Add playwright as a dependency
- Deploy examples as well
- Added setup rust and more deploy iteration
- Update package.json for publishing
- Update the lockfile
- Add version script
- Version v0.1.0
- Pnpm publish task
- Fix e2e tests
- Ignore public/ dirs from prettier
- Add metadata to cfasim-model
- Update latest branch

### Documentation

- Added a deploy action for docs

### Features

- Added cfasim-ui components with docs
- Added cli with new command and docs
- Add ModelOutput feature
- Add DataTable component
- Topbar, LightDarkToggle, ChartMenu

### Refactor

- **cfasim-ui:** Move components and charts into individual folders

### Tests

- Added playwright e2e tests for components


