<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  ref,
  shallowRef,
  watch,
  onMounted,
  onUnmounted,
  toRaw,
  useSlots,
  useId,
  onBeforeUpdate,
} from "vue";
import {
  geoPath,
  geoMercator,
  geoEquirectangular,
  geoEqualEarth,
  geoCentroid,
  geoArea,
  type GeoProjection,
  type GeoPermissibleObjects,
} from "d3-geo";
import {
  geoAlbersUsa,
  geoAlbersUsaTerritories,
} from "../_shared/albersUsaTerritories.js";
import {
  zoom as d3Zoom,
  zoomIdentity,
  zoomTransform,
  type ZoomTransform,
} from "d3-zoom";
import { select } from "d3-selection";
// Side-effect import: enables `selection.transition()` on d3 selections so
// `applyFocus` can animate the zoom transform.
import "d3-transition";
import { feature, mesh, merge } from "topojson-client";
import {
  meshCounties,
  countyBordersPredicate,
  hsaBordersPredicate,
  pad5,
} from "./bordersMesh.js";
import type {
  Topology,
  GeometryCollection,
  GeometryObject,
} from "topojson-specification";
import { formatNumber, type NumberFormat } from "@cfasim-ui/shared";
import ChartMenu from "../ChartMenu/ChartMenu.vue";
import { composeMapExport, renameHatchPatterns } from "./exportCompose.js";
import {
  hatchPath,
  HATCH_DEFAULTS,
  HATCH_LUMINANCE_SPLIT,
  HATCH_ON_DARK,
  HATCH_ON_LIGHT,
} from "./hatch.js";
import {
  useChartPartVisibility,
  type ChartPartVisibility,
} from "../_shared/useChartPartVisibility.js";
import ChartFullscreenHost from "../_shared/ChartFullscreenHost.vue";
import ChartSizeControls from "../ChartMenu/ChartSizeControls.vue";
import type { ChartMenuItem } from "../ChartMenu/ChartMenu.vue";
import {
  exportMenuItems,
  menuItemFilter,
  useCopyFeedback,
} from "../_shared/useChartMenu.js";
import type { ChartMenuItemKey } from "../_shared/chartProps.js";
import { useChartDefaults } from "../_shared/chartDefaults.js";
import {
  buildScene,
  buildPicking,
  syncFeatureStyles,
  drawBase,
  drawHoverHighlight,
  pickIndexAt,
  type CanvasScene,
  type CanvasDrawState,
  type CanvasOverlayItem,
  type CanvasHighlightItem,
  type CanvasView,
} from "./canvasLayer.js";
import {
  useChartFullscreen,
  useFacetGuest,
  isTouchDevice,
  ChartZoomControls,
  parseRgb,
  relativeLuminance,
  resolveColorToRgb,
  pickContrastColor,
  useMapTheme,
  mapThemeDefaults,
  LIGHT_HIGHLIGHT,
  TITLE_FONT_SIZE,
  TITLE_LINE_HEIGHT,
  TITLE_FONT_WEIGHT,
  SUBTITLE_DEFAULTS,
  NOTE_DEFAULTS,
  type MapTheme,
  type TitleStyle,
  type LabelStyle,
  type ChartAnnotation,
  type MapAnnotation,
} from "../_shared/index.js";
import {
  menuStyle,
  type ChartControlsPosition,
} from "../_shared/chartControls.js";
import ChoroplethControls from "./ChoroplethControls.vue";
import { placeTooltip } from "../tooltip-position.js";
import ChoroplethTooltip, {
  type ChoroplethTooltipData,
} from "./ChoroplethTooltip.vue";
import { layoutCities, boxFor, LINE_HEIGHT } from "./cityLayout.js";
import type { CityMarker, ZoomTransformLike } from "./cityLayout.js";
import {
  layoutPoints,
  maxPointValue,
  pointAt,
  pointRadiusPx,
  sizeLegendValues,
  type MapPoint,
  type PlacedPoint,
  type PointCategory,
  type PointSizeScale,
  type PointStyle,
} from "./pointLayout.js";
import {
  layoutStateLabels,
  fipsToStateAbbr,
  decimateRing,
  ringAreaCentroid,
  type StateLabelFeature,
} from "./stateLabelLayout.js";
import {
  resolveGeoOverrides,
  serializeOverrides,
  parseOverrides,
  mixFeatures,
  stateOfId,
  type LevelLookup,
  type OverrideResolution,
} from "./mixedGeo.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export type GeoType = "states" | "counties" | "hsas";

export interface StateData {
  /** FIPS code (e.g. "06" for California, "04015" for a county) or name */
  id: string;
  value: number | string;
  /**
   * Geographic level of *this row*, when it differs from the map's `geoType`.
   * The state the row belongs to is then re-tiled at this level: on a county
   * map, `{ id: "06", geoType: "states" }` draws California as one merged
   * shape carrying this value; on a state map, `{ id: "36061", geoType:
   * "counties" }` breaks New York out into its counties. Rows at the base
   * level (the common case) leave `geoType` unset. Ignores `dataGeoType` —
   * an off-level row is looked up by its own id.
   */
  geoType?: GeoType;
  /**
   * Draw hatch lines over this row's fill, to flag it apart from its value
   * (limited coverage, a preliminary figure). `false` leaves a row plain
   * where its scale stop is hatched. Styled by `hatchStyle`, and named in
   * the legend and the accessible name by `hatchLabel`.
   */
  hatch?: boolean;
}

/** The lines of a hatched fill. Sizes are CSS px and hold at any zoom. */
export interface HatchStyle {
  /**
   * Line color: any CSS color, including `var()` and `light-dark()`.
   * Default: translucent white over a dark fill, translucent black over a
   * light one.
   */
  color?: string;
  /** Distance between line centers. Default: 6 */
  spacing?: number;
  /** Line width. Default: 1.5 */
  width?: number;
  /** Degrees counterclockwise from horizontal. Default: 45 */
  angle?: number;
}

export interface ChoroplethColorScale {
  /**
   * Minimum color. Any CSS color, including `var()` and `light-dark()`,
   * resolved against the map's container. Default: "#e5f0fa"
   */
  min?: string;
  /** Maximum color (any CSS color, as `min`). Default: "#08519c" */
  max?: string;
  /**
   * Fixed value range mapped onto `min`..`max`, so colors keep their
   * meaning while `data` changes (an animated map, a probability in
   * `[0, 1]`). Default: the min and max of the numeric `data` values.
   * Values outside the domain take the end colors.
   */
  domain?: [number, number];
}

export interface ThresholdStop {
  /** Lower bound (inclusive). Values at or above this threshold get this color. */
  min: number;
  /** Any CSS color, including `var()` and `light-dark()`. */
  color: string;
  /** Optional feature border for values in this stop. Falls back to `theme.stroke`. */
  stroke?: string;
  /** Optional hover/focus border for values in this stop. Falls back to `theme.highlight`. */
  highlight?: string;
  /** Optional label for the legend (defaults to the min value) */
  label?: string;
  /** Draw hatch lines over this stop's fill, on the map and in the legend. */
  hatch?: boolean;
}

export interface CategoricalStop {
  /** The categorical value to match */
  value: string;
  /** Any CSS color, including `var()` and `light-dark()`. */
  color: string;
  /** Optional feature border for this category. Falls back to `theme.stroke`. */
  stroke?: string;
  /** Optional hover/focus border for this category. Falls back to `theme.highlight`. */
  highlight?: string;
  /** Draw hatch lines over this category's fill, on the map and in the legend. */
  hatch?: boolean;
}

/**
 * A focused feature. Pass a plain string to focus a feature in the map's
 * current `geoType` with the default solid highlight, or an object to
 * specify a different `geoType` (drawn as an overlay on top of the base
 * map) and/or a `style`.
 */
export type FocusStyle = "solid" | "dashed" | "dotted";

export interface FocusItem {
  /** Feature id (FIPS code, HSA code) or name. */
  id: string;
  /** Defaults to the map's `geoType`. Cross-geoType items render as
   * non-interactive outlines on top of the base map. */
  geoType?: GeoType;
  /** Outline style. `"solid"` (default) matches the hover highlight;
   * `"dashed"` uses long dashes; `"dotted"` uses small round dots —
   * useful when stacking multiple outlines of different geoTypes. */
  style?: FocusStyle;
  /** Stroke color for the outline. In-place highlights (items in the
   * base geoType) default to the theme's `highlight` (pure black/white
   * following the color scheme); cross-geoType overlay paths default to
   * `"#fff"`. */
  stroke?: string;
  /** Outline width in CSS px. Defaults to the map's stroke width + 1
   * for in-place highlights and + 1.5 for cross-geoType overlays. */
  strokeWidth?: number;
}

export type FocusValue = string | FocusItem | Array<string | FocusItem> | null;

/**
 * Custom geography for the map (the `regions` prop): any set of regions,
 * from a TopoJSON topology or a GeoJSON FeatureCollection. Selects the
 * generic mode, where the US-specific props are ignored.
 */
export interface RegionsSource {
  /** TopoJSON topology; `object` names the object to draw (defaults to the
   * topology's first object). Smaller on the wire than GeoJSON. */
  topology?: Topology;
  object?: string;
  /** GeoJSON FeatureCollection to draw instead of a topology. */
  geojson?: GeoJSON.FeatureCollection;
  /** Feature property holding each region's id. Default `"id"`; a feature
   * without that property falls back to its top-level `id`. */
  idProperty?: string;
  /** Feature property holding each region's display name (tooltip, accessible
   * name). Default `"name"`; falls back to the id. */
  nameProperty?: string;
  /**
   * A second set of regions drawn as a borders mesh on top of the map (styled
   * by `theme.borders`), the way state borders sit over counties. `object`
   * names another object of `topology` and meshes only the edges shared by
   * two of its regions. `geojson` draws every ring of every feature in the
   * collection, exterior included.
   */
  borders?: { object?: string; geojson?: GeoJSON.FeatureCollection };
}

/**
 * The county-to-HSA tables from `@cfasim-ui/charts/hsa-mapping`, passed in
 * by the consumer so a map that never draws HSAs never bundles them.
 */
export interface HsaMapping {
  /** 5-digit county FIPS → 6-digit HSA code. */
  fipsToHsa: Record<string, string>;
  /** HSA code → name. */
  hsaNames: Record<string, string>;
}

export type MapProjectionName =
  | "albersUsa"
  | "albersUsaTerritories"
  | "mercator"
  | "equirectangular"
  | "equalEarth";

/**
 * A named d3-geo projection, or a factory returning any `GeoProjection`
 * (rotated, conic, ...). The map calls `fitExtent` on the result, so only
 * the projection's shape matters, not its scale or translate.
 */
export type MapProjection =
  MapProjectionName | ((width: number, height: number) => GeoProjection);

const props = withDefaults(
  defineProps<{
    /** TopoJSON topology object (e.g. from us-atlas/states-10m.json or us-atlas/counties-10m.json).
     * Must contain a "states" object for geoType="states", or both "states" and "counties" objects
     * for geoType="counties" or geoType="hsas". For HSA maps, the pre-merged
     * `usHsaTopology` from `@cfasim-ui/charts/us-hsa-topology` (an "hsas" +
     * "states" topology, about half the size of a counties topology) can be
     * passed instead of a counties topology. Not used when `regions` is set. */
    topology?: Topology;
    /**
     * Draw a custom geography (any TopoJSON object or GeoJSON collection)
     * instead of the US topology; see `RegionsSource`. The US-only props
     * are ignored while it is set.
     */
    regions?: RegionsSource;
    /**
     * Map projection: `"albersUsa"` (the US-mode default; 50 states + DC),
     * `"albersUsaTerritories"` (Albers USA plus insets for Puerto Rico, the
     * Virgin Islands, Guam, the Northern Marianas and American Samoa),
     * `"mercator"` (the default with `regions`), `"equirectangular"`,
     * `"equalEarth"`, or a
     * factory `(width, height) => GeoProjection` for any other d3-geo
     * projection. Always fitted to the drawn regions. The d3-geo projections
     * are re-exported from `@cfasim-ui/charts` (`geoMercator`, ...).
     */
    projection?: MapProjection;
    /**
     * The county-to-HSA tables, needed whenever the map draws or groups by
     * HSAs: `geoType`/`dataGeoType` `"hsas"`, an HSA row in `data`, an HSA
     * `focus` item, or `theme.hsaBorders` on a county or state map. Import
     * `{ fipsToHsa, hsaNames }` from `@cfasim-ui/charts/hsa-mapping` (a
     * ~25 KB gzipped chunk) and pass them; the HSA geometry stays hidden
     * (`aria-busy`) until they arrive, and the map warns once if they are
     * missing.
     */
    hsaMapping?: HsaMapping | null;
    data?: StateData[];
    /** Geographic type: "states" (default), "counties", or "hsas" (Health Service Areas) */
    geoType?: GeoType;
    /**
     * GeoType of the entries in `data`, if different from `geoType`. Lets
     * you color a county-level base map by HSA values (each county fills
     * with its parent HSA's value) or by state values, without changing
     * the rendered/interactive geometry. Supported combinations:
     * `counties` ← `hsas`, `counties` ← `states`, `hsas` ← `states`.
     * When unset, data ids must match the base `geoType`. Re-keys the whole
     * dataset — to mix levels on one map (a county map where California
     * reports one statewide value), set `geoType` on the individual rows
     * instead.
     */
    dataGeoType?: GeoType;
    /**
     * Scope the map to a single state: render only that state's outline with
     * its `counties` or `hsas` inside it (no surrounding states), and refit
     * the projection to zoom to it. Accepts a state name ("California") or a
     * 2-digit FIPS code ("06"). Requires a counties topology when `geoType`
     * is `"counties"` or `"hsas"`. If the value matches no state, the full
     * national map is rendered and a warning is logged.
     */
    state?: string;
    width?: number;
    height?: number;
    /**
     * Tighten the national (multi-state) fit by cropping the Alaska/Hawaii
     * overhang so the contiguous US fills more of the frame. `false`/`0`
     * (default) fits every region into view; `true`/`1` fits the lower-48 to
     * the frame and lets Alaska's western tail (and Hawaii) clip into the
     * lower-left corner. A number in between (e.g. `0.5`) crops partway.
     * Applies to national states, counties, and HSA maps; no effect in
     * single-state mode.
     */
    tightFit?: boolean | number;
    colorScale?: ChoroplethColorScale | ThresholdStop[] | CategoricalStop[];
    /**
     * Map title. `\n` in the string creates additional lines, each
     * adding `titleStyle.lineHeight` (default 18px) of vertical space.
     */
    title?: string;
    /** Styling for the map title. See `TitleStyle`. */
    titleStyle?: TitleStyle;
    /**
     * Secondary text under the title, smaller and lighter. Wraps to the
     * map's width, and `\n` forces a line break. Drawn with or without a
     * `title`.
     */
    subtitle?: string;
    /**
     * Styling for the subtitle. Defaults: font-size 12, line-height 16,
     * font-weight 400, and the title's `align`. See `TitleStyle`.
     */
    subtitleStyle?: TitleStyle;
    /**
     * Text under the map: a source, a caveat, a method. Wraps to the
     * map's width, and `\n` forces a line break.
     */
    note?: string;
    /**
     * Styling for the note. Defaults: font-size 11, line-height 14,
     * font-weight 400, align `"left"`. See `TitleStyle`.
     */
    noteStyle?: TitleStyle;
    /**
     * When the title is drawn. `"expanded"` leaves it off the chart on the
     * page, for a page that states it itself, and draws it in the expanded
     * view and in the images the menu saves or copies. Defaults to
     * `"always"`.
     */
    showTitle?: ChartPartVisibility;
    /** When the subtitle is drawn, as `showTitle`. Defaults to `showTitle`. */
    showSubtitle?: ChartPartVisibility;
    /** When the note is drawn, as `showTitle`. Defaults to `"always"`. */
    showNote?: ChartPartVisibility;
    /** When the legend is drawn, as `showTitle`. Defaults to `"always"`. */
    showLegend?: ChartPartVisibility;
    /**
     * Side of the `controls` slot. `"right"` (default) is the end of the
     * title's line, or a row over the map when that line has no room.
     * `"left"` is always that row.
     */
    controlsPosition?: ChartControlsPosition;
    /**
     * ARIA role for the map's root element. Defaults to `"figure"` when an
     * accessible name is present (from `ariaLabel` or `title`), so screen
     * readers announce the map as a labeled figure while its controls (menu,
     * reset) stay reachable. Pass `"img"` to expose it as a single image
     * (which hides the inner controls from assistive tech), or your own role.
     */
    role?: string;
    /**
     * Accessible name for the map, announced by screen readers via the root
     * element's `aria-label`. Defaults to the `title` prop. The individual
     * regions aren't exposed to assistive tech, so set this to a short summary
     * of what the map shows.
     */
    ariaLabel?: string;
    /** Styling for the legend (title, swatch labels, and continuous-scale ticks). */
    legendStyle?: LabelStyle;
    /**
     * Map paint styling: base fill for features without data, feature
     * strokes, the state-borders mesh, an exterior outline, a background
     * wash, and the hover/focus highlight. Every color accepts any CSS
     * color (`var()`, `light-dark()`, `color-mix()`), resolved against
     * the map's container and re-applied automatically when the page
     * theme changes. Defaults route through `--choropleth-*` custom
     * properties (e.g. `--choropleth-outline` enables the exterior
     * outline), so a stylesheet alone can theme every map. See `MapTheme`.
     */
    theme?: MapTheme;
    menu?: boolean | string;
    /**
     * Which chart menu items to offer, in the menu's fixed order. Default:
     * all of them. The copy items also need the clipboard (a secure
     * context), and the SVG items a `renderer` of `"svg"`.
     */
    menuItems?: ChartMenuItemKey[];
    /** Show legend. Default: true */
    legend?: boolean;
    /** Title displayed next to the legend */
    legendTitle?: string;
    /** The lines drawn over hatched rows and scale stops; see `HatchStyle`. */
    hatchStyle?: HatchStyle;
    /**
     * What a hatched `data` row means. Adds a hatched swatch with this
     * label to the legend, and appends it to the accessible name of each
     * row with `hatch: true`.
     */
    hatchLabel?: string;
    /**
     * Enable the activate-to-zoom interaction. Default `false` — the map
     * is fully static (tooltips and click-select still work, and
     * programmatic `focus` zoom still applies). When enabled, clicks and
     * taps still only select; the first *zoom* is what switches panning
     * on: desktop double-click (or the always-visible +/−/reset controls,
     * or a programmatic focus zoom) zooms in place, and on touch a double
     * tap expands the map to fill the window, where one finger pans,
     * pinch zooms, and a tap selects. The scroll wheel never zooms
     * inline, so the map can't hijack page scrolling.
     */
    zoom?: boolean;
    /**
     * Interaction style when `zoom` is enabled. `"activate"` (default)
     * keeps the map static until a double-click / tap / feature click, so
     * the page scrolls freely past it. `"scroll"` makes the map immediately
     * interactive — the wheel zooms, dragging pans, and touch gestures work
     * inline with no tap-to-expand step. Use it for full-page experiences
     * where the map is the main surface and there's no page scroll to
     * hijack.
     */
    zoomMode?: "activate" | "scroll";
    /**
     * On touch devices, expand the map to fill the window on a double
     * tap. Default `true`. Set `false` to zoom in place instead: a double
     * tap (or pinch) zooms the inline map on that point, after which
     * one-finger pan / pinch work and the +/−/reset controls render
     * inline. Single taps select in both modes. Note the zoomed in-place
     * map captures touch scrolling over it. No effect on desktop or when
     * `zoom` is off; `zoom-mode="scroll"` already implies inline
     * interaction.
     */
    touchExpand?: boolean;
    /**
     * Show the grey "Double click to zoom" / "Double tap to zoom"
     * affordance over the top of the map while the zoom gesture hasn't
     * been used yet. Default `true`; set `false` to hide it. No effect
     * when `zoom` is off.
     */
    zoomHint?: boolean;
    /**
     * Tooltip activation mode. `"none"` keeps the tooltip off where
     * `provideChartDefaults` sets a trigger.
     */
    tooltipTrigger?: "hover" | "click" | "none";
    /**
     * @deprecated Use the `#tooltip` slot instead, which gives you full Vue
     * rendering (components, scoped styles, reactivity). This HTML-string
     * formatter is kept for backwards compatibility and will be removed in a
     * future release.
     */
    tooltipFormat?: (data: {
      id: string;
      name: string;
      value?: number | string;
    }) => string;
    /**
     * Formatter for numeric values shown in the default tooltip. Accepts a
     * preset name, a printf-style format string, or a function. Ignored when
     * `tooltipFormat` is provided (the caller controls the entire tooltip in
     * that case). See `formatNumber` in `@cfasim-ui/shared`.
     */
    tooltipValueFormat?: NumberFormat;
    /**
     * Boundary for tooltip flip/clamp. `"none"` always places to the right of
     * the pointer with no clamping. `"chart"` uses the map container's
     * bounding box. `"window"` (default) uses the viewport.
     */
    tooltipClamp?: "none" | "chart" | "window";
    /**
     * Feature(s) to pan/zoom to. Accepts a feature id (FIPS code, HSA
     * code, or feature name), a `FocusItem` object, or an array of
     * either. `FocusItem` lets you pin features from a different
     * `geoType` than the base map (drawn as a non-interactive outline) or
     * pick a `style` ("solid" / "dashed"). All items contribute to the
     * zoom bounds. Pass `null` or an empty array to clear focus — the
     * current pan/zoom transform is preserved; only the highlight is
     * removed. Works with `v-model:focus`: clicking an unfocused feature
     * (in the base geoType) emits its id; clicking the focused feature
     * emits `null`. The built-in reset button clears focus *and* resets
     * the zoom. If a tooltip is configured, focusing a feature in the
     * base geoType shows its tooltip.
     */
    focus?: FocusValue;
    /** Scale factor applied when `focus` is set. Default: 4 */
    focusZoomLevel?: number;
    /**
     * Whether setting `focus` pans/zooms to fit the focused feature.
     * Default `true`. Set `false` to highlight (and draw cross-geoType
     * overlays) without changing the current pan/zoom — useful for a
     * click-to-select interaction where the map should stay put. The
     * built-in reset button is unaffected.
     */
    focusZoom?: boolean;
    /**
     * Rendering backend, switchable at runtime (zoom/pan carry over).
     * `"svg"` (default) keeps one DOM path per feature — every feature
     * carries an accessible name ("Name: value" via `aria-label`, plus a
     * native `<title>` tooltip when no interactive tooltip is configured)
     * and the menu offers SVG export. `"canvas"` paints every feature
     * into a single canvas: much faster for dense maps (counties, HSAs)
     * and on mobile WebKit, with identical interactions. In canvas mode
     * the menu offers PNG export only, and there is no per-feature DOM
     * for assistive tech — stay on SVG where that matters.
     */
    renderer?: "svg" | "canvas";
    /**
     * Whether the map is expanded to fill the window. Use
     * `v-model:fullscreen` to follow the menu's Fullscreen item and the
     * close button, or to expand the map yourself.
     */
    fullscreen?: boolean;
    /**
     * Where to teleport the expanded map's dialog. A CSS selector or
     * element; the dialog stays beside the map when unset. Rarely needed:
     * the expanded map is a modal dialog in the browser's top layer, so no
     * ancestor's `transform`, `overflow` or stacking context can trap or
     * cover it.
     */
    fullscreenTarget?: string | HTMLElement;
    /**
     * Optional decorative overlay of city markers, each `{ name,
     * coordinates: [lng, lat], capital? }`. Every city is a dot; `capital`
     * cities take first pick when labels would collide and are never dropped
     * (their label is lightly emphasized). Any non-capital label that can't be
     * placed without overlapping is dropped (its dot stays). Purely visual:
     * the markers don't capture pointer events, so the choropleth's own
     * hover/click is unaffected. The `@cfasim-ui/charts/us-cities` subpath
     * ships a ready-made US dataset with `nationalCityMarkers()` /
     * `stateCityMarkers()` helpers.
     */
    cities?: CityMarker[];
    /**
     * Default minimum zoom scale for `cities` that don't set their own
     * `minZoom`, so they act as a zoom-in detail layer. Default `2` (one zoom
     * level = 2×): such markers stay hidden until the user zooms in one level.
     * Set to `1` to show them from the start. Per-city `minZoom` overrides this
     * (level-of-detail: reveal more cities as you zoom in). Only applies when
     * `zoom` is enabled — a static map has no way to zoom, so its `cities`
     * always show.
     */
    citiesMinZoom?: number;
    /**
     * Points drawn over the map, each a circle at `coordinates: [lng, lat]`:
     * outbreak sites, facilities, case counts. A point shows a tooltip on
     * hover, emits `pointHover` and `pointClick`, and is reachable from the
     * keyboard. Circles keep their on-screen size as the map zooms, and
     * shrink with a map rendered small. Works on any geography, including
     * `regions`. See `MapPoint`.
     */
    points?: MapPoint[];
    /**
     * Point radius: a number of CSS px for every point (default 4), or a
     * `PointSizeScale` that sizes each point by its `value`, proportional
     * in area, and adds the sizes to the legend.
     */
    pointSize?: number | PointSizeScale;
    /**
     * Styles and legend entries for groups of points, matched to
     * `MapPoint.category`. Pair a color with a second cue, such as a
     * hollow ring (`fillOpacity: 0`) against a filled dot, so the groups
     * don't differ by color alone.
     */
    pointCategories?: PointCategory[];
    /**
     * What a point with no category is, such as "Reported cases". Adds a
     * dot with this label to the legend, and appends it to the accessible
     * name of each such point.
     */
    pointLabel?: string;
    /**
     * Text notes on the map, each anchored at `coordinates: [lng, lat]`
     * with a pixel `offset` to its label and an optional pointer line.
     * They follow pan and zoom, and shrink with a map rendered small. See
     * `MapAnnotation`.
     */
    annotations?: MapAnnotation[];
    /**
     * Label each state with its USPS abbreviation. A label that fits renders
     * centered inside its state, colored dark or light for contrast against
     * that state's fill; a state too small for its label gets a callout —
     * the abbreviation sits beside the state over open background with a
     * leader line pointing at it (the VT/NH/MA/RI/CT stack on a national
     * map). Labels re-fit as you zoom, so a called-out state gains an
     * inside label once it's big enough on screen. Works on any `geoType`
     * (labels always mark states); non-interactive. Default `false`.
     */
    stateLabels?: boolean;
    /**
     * Enlarge the District of Columbia so it can be seen and interacted
     * with at the national overview. `true` enlarges 4x; a number sets the
     * factor. Zoom-aware: as you zoom in, DC holds that enlarged on-screen
     * size until its true geography reaches it (zoom factor >= the scale),
     * after which it renders at its actual size - zoomed-in views are
     * never distorted. Applies to DC's feature at every level: the state
     * on a states map, county 11001 on a county map, DC's HSA on an HSA
     * map. The enlarged shape is what you see and what you hover/click;
     * ids and data values are untouched. No effect in single-state mode.
     * Default (`null` = auto): enabled (4x) on state-level maps, where DC
     * is otherwise a few pixels wide; off on county/HSA maps. Pass `false`
     * to turn it off.
     */
    enlargeDc?: boolean | number | null;
    /**
     * Minimum zoom scale at which the county-borders mesh
     * (`theme.countyBorders`) shows, so it can act as a zoom-in detail
     * layer: e.g. `2` keeps county lines hidden until the user zooms in
     * one level. Default `1` (always visible). Only applies when `zoom` is
     * enabled — a static map has no way to zoom, so its county borders
     * always show.
     */
    countyBordersMinZoom?: number;
    /**
     * Keyboard access to the features (svg renderer only). The map is one
     * tab stop: the arrow keys move through the features in name order,
     * Home and End jump to the first and last, each showing its tooltip
     * as a hover would; Enter or Space selects the feature as a click
     * does; Escape hides the tooltip. `points` are a second tab stop that
     * works the same way, in both renderers. Default `true`.
     */
    keyboard?: boolean;
    /**
     * Builds a feature's accessible name (its `aria-label`, and the SVG
     * `<title>` when no interactive tooltip is set). Default: the name,
     * or `"Name: value"` with the value formatted as in the tooltip. Use
     * it to spell out what a category id or a bare number means. Read
     * when the paths are built and when `data` changes.
     */
    featureLabel?: (data: {
      id: string;
      name: string;
      value?: number | string;
      /** Whether the feature's `data` row sets `hatch: true`. */
      hatch: boolean;
    }) => string;
  }>(),
  {
    geoType: "states",
    menu: true,
    legend: true,
    zoom: false,
    renderer: "svg",
    zoomMode: "activate",
    touchExpand: true,
    zoomHint: true,
    tooltipClamp: "window",
    focusZoomLevel: 4,
    focusZoom: true,
    tightFit: false,
    citiesMinZoom: 2,
    stateLabels: false,
    // null = auto (see the prop docs); a plain absent boolean prop would be
    // cast to false by Vue, hiding the states-map default.
    enlargeDc: null,
    countyBordersMinZoom: 1,
    keyboard: true,
  },
);

// Accessible name for the whole map; falls back to the visible title.
const chartAriaLabel = computed(() => props.ariaLabel ?? props.title);
// Label the map as a figure when it has a name (keeps inner controls
// reachable, unlike role="img"). An explicit `role` prop always wins.
const chartRole = computed(
  () => props.role ?? (chartAriaLabel.value ? "figure" : undefined),
);

// ─── Generic geography (`regions`) ───────────────────────────────────────
// With `regions` set the map draws the caller's own feature set and every
// US-specific prop is ignored: no FIPS id widths, no HSA table, no state
// scoping, labels, DC enlargement, or tight fit. Everything downstream of
// `featuresGeo` / `stateBordersPath` / `outlineMesh` is geography-agnostic.
const isGeneric = computed(() => props.regions != null);

// The one source of US geometry. Undefined in generic mode, so every US
// reader (states, counties, HSAs, the decor meshes) goes empty instead of
// painting under the custom regions.
const usTopology = computed<Topology | undefined>(() =>
  isGeneric.value ? undefined : (toRaw(props.topology) as Topology | undefined),
);
// The US-only overlay props, masked once for every consumer.
const usStateLabels = computed(() => !isGeneric.value && props.stateLabels);
const usCities = computed(() => (isGeneric.value ? undefined : props.cities));

// The level a row's or focus item's `geoType` means: generic maps have one
// level, so a per-item geoType is ignored there.
function levelOfItem(explicit?: GeoType): GeoType {
  return isGeneric.value ? props.geoType : (explicit ?? props.geoType);
}

let warnedIgnoredUsProps = false;
watch(
  () => [props.regions, props.topology] as const,
  ([regions, topology]) => {
    if (!regions) {
      if (!topology) {
        console.warn(
          "[ChoroplethMap] pass `topology` (US states/counties/HSAs) or `regions` (custom geography); nothing to draw.",
        );
      }
      return;
    }
    if (warnedIgnoredUsProps) return;
    const ignored = [
      topology && "topology",
      props.geoType !== "states" && "geoType",
      props.dataGeoType && "dataGeoType",
      props.state && "state",
      props.tightFit && "tightFit",
      props.stateLabels && "stateLabels",
      props.enlargeDc && "enlargeDc",
      props.cities?.length && "cities",
    ].filter(Boolean);
    if (ignored.length) {
      warnedIgnoredUsProps = true;
      console.warn(
        `[ChoroplethMap] \`regions\` is set, so these US-only props are ignored: ${ignored.join(", ")}.`,
      );
    }
  },
  { immediate: true },
);

// The template root is a ChartFullscreenHost, which moves the wrapper into
// its dialog, so fallthrough attrs (class, style, data-*, id…) can't
// auto-inherit: forward them onto the wrapper manually.
defineOptions({ inheritAttrs: false });

const emit = defineEmits<{
  (
    e: "stateClick",
    state: { id: string; name: string; value?: number | string },
  ): void;
  (
    e: "stateHover",
    state: { id: string; name: string; value?: number | string } | null,
  ): void;
  (e: "update:focus", focus: string | null): void;
  /** A point was clicked, tapped, or activated from the keyboard. */
  (e: "pointClick", point: PointPayload): void;
  /** The pointer or keyboard focus moved onto a point, or off it (`null`). */
  (e: "pointHover", point: PointPayload | null): void;
  /** The map expanded to fill the window, or collapsed. */
  (e: "update:fullscreen", expanded: boolean): void;
}>();

type ChoroplethFeature = GeoJSON.Feature<
  GeoJSON.Geometry | null,
  { name?: string }
>;

/** Public payload shape — slot props, hover/click emits, tooltip cache. */
interface TooltipPayload {
  id: string;
  name: string;
  value?: number | string;
  feature: ChoroplethFeature;
}

/** What `pointClick`, `pointHover` and the `#point-tooltip` slot carry. */
export interface PointPayload {
  /** The point's `id`, or its index in `points` as a string. */
  id: string;
  /** The point as passed in `points`. */
  point: MapPoint;
  /** The point's `pointCategories` entry, when its `category` matches one. */
  category?: PointCategory;
}

defineSlots<{
  /**
   * Controls for the map, such as a switch or a select, in its header.
   * They stay with the map when it expands, and out of its images.
   */
  controls?(): unknown;
  tooltip?(props: TooltipPayload): unknown;
  /** Tooltip content for a point; defaults to its name, value and category. */
  "point-tooltip"?(props: PointPayload): unknown;
}>();

// The child types `feature` as `unknown` (it has no map-specific knowledge);
// we always store a ChoroplethFeature, so narrow it back at the single point
// where we forward the slot.
const narrowSlotProps = (
  raw: { feature: unknown } & Omit<TooltipPayload, "feature">,
): TooltipPayload => raw as TooltipPayload;
// Likewise for a point's tooltip, which the child carries as `point`.
const narrowPointSlotProps = (raw: { point?: unknown }): PointPayload =>
  raw.point as PointPayload;

const containerRef = ref<HTMLElement | null>(null);
const headerRef = ref<HTMLElement | null>(null);
/** Center of the controls beside the menu, for its trigger to line up with. */
const menuCenter = ref<number>();

// ─── Map theme ────────────────────────────────────────────────────────────
// All paint styling resolves through a hidden probe in the wrapper (see
// _shared/mapTheme.ts): any CSS color works on both backends, and a page
// theme flip re-resolves + repaints via the reactive `resolvedTheme`.
const mapTheme = useMapTheme(containerRef, () => props.theme);
const resolvedTheme = mapTheme.resolved;

const svgRef = ref<SVGSVGElement | null>(null);
// `mapGroupRef` is the zoom target. Inside it we split into two layers:
// `baseGroupRef` holds feature paths + the state-borders mesh and absorbs
// click/hover events, while `overlayGroupRef` holds focus overlay paths
// and always sits above so cross-geoType outlines never get covered by a
// hover-raised base path.
const mapGroupRef = ref<SVGGElement | null>(null);
const baseGroupRef = ref<SVGGElement | null>(null);
const overlayGroupRef = ref<SVGGElement | null>(null);
// City overlay lives OUTSIDE mapGroupRef: it's positioned by applying the zoom
// transform in JS (renderCityLayer), so it works identically in svg and canvas
// mode (where mapGroupRef stays at identity) and keeps a constant on-screen
// marker/label size under zoom.
const cityLayerRef = ref<SVGGElement | null>(null);
// State-abbreviation labels share the same overlay svg (below the cities).
const stateLabelLayerRef = ref<SVGGElement | null>(null);
const cityOverlayRef = ref<SVGSVGElement | null>(null);
const tooltipChildRef = ref<InstanceType<typeof ChoroplethTooltip> | null>(
  null,
);
const slots = useSlots();
// Slots are not reactive, but a parent that adds or drops its #tooltip slot
// (a narrow layout trading the float for a panel, say) re-renders this
// component with the new slots in place before `beforeUpdate`, so presence
// is re-read there. Gates the teleported tooltip and the SVG <title> (the
// native-tooltip half of the per-feature name; the aria-label half is
// unconditional).
const hasTooltipSlot = ref(!!slots.tooltip);
const hasPointTooltipSlot = ref(!!slots["point-tooltip"]);
onBeforeUpdate(() => {
  hasTooltipSlot.value = !!slots.tooltip;
  hasPointTooltipSlot.value = !!slots["point-tooltip"];
});
const chartDefaults = useChartDefaults(props);
const hasInteractiveTooltip = computed(
  () =>
    !!chartDefaults.tooltipTrigger.value ||
    !!props.tooltipFormat ||
    hasTooltipSlot.value,
);

/**
 * Inline style for the legend container. Font properties cascade to
 * children (legend title, swatch labels, continuous-scale ticks).
 */
const legendInlineStyle = computed(() => {
  const s = chartDefaults.legendStyle.value;
  const style: Record<string, string> = {};
  if (s?.fontSize != null) style["font-size"] = `${s.fontSize}px`;
  if (s?.fontWeight != null) style["font-weight"] = String(s.fontWeight);
  if (s?.color != null) style.color = s.color;
  return style;
});

/** Inline style for the title element, applying TitleStyle overrides. */
const titleInlineStyle = computed(() => {
  const s = chartDefaults.titleStyle.value;
  const style: Record<string, string> = {
    "font-size": `${s?.fontSize ?? TITLE_FONT_SIZE}px`,
    "line-height": `${s?.lineHeight ?? TITLE_LINE_HEIGHT}px`,
    "font-weight": String(s?.fontWeight ?? TITLE_FONT_WEIGHT),
    "text-align": s?.align ?? "left",
    width: "100%",
  };
  if (s?.color) style.color = s.color;
  return style;
});

/** Inline style for the subtitle or the note: its defaults under the overrides. */
function secondaryTextStyle(
  s: TitleStyle | undefined,
  defaults: { fontSize: number; lineHeight: number; fontWeight: number },
  align: TitleStyle["align"],
) {
  const style: Record<string, string> = {
    "font-size": `${s?.fontSize ?? defaults.fontSize}px`,
    "line-height": `${s?.lineHeight ?? defaults.lineHeight}px`,
    "font-weight": String(s?.fontWeight ?? defaults.fontWeight),
    "text-align": align ?? "left",
  };
  // A custom color is drawn as given, without the default dimming.
  if (s?.color) {
    style.color = s.color;
    style.opacity = "1";
  }
  return style;
}
const subtitleInlineStyle = computed(() => {
  const s = chartDefaults.subtitleStyle.value;
  return secondaryTextStyle(
    s,
    SUBTITLE_DEFAULTS,
    s?.align ?? chartDefaults.titleStyle.value?.align,
  );
});
const noteInlineStyle = computed(() => {
  const s = chartDefaults.noteStyle.value;
  return secondaryTextStyle(s, NOTE_DEFAULTS, s?.align);
});
// Imperative path bookkeeping. Plain Maps rather than refs — Vue never reads
// these from a render scope, so mutating them does not trigger re-renders.
const pathsByFeatureId = new Map<string, SVGPathElement>();
const tooltipDataById = new Map<string, TooltipPayload>();
let bordersPathEl: SVGPathElement | null = null;
let countyBordersPathEl: SVGPathElement | null = null;
let hsaBordersPathEl: SVGPathElement | null = null;
// Exterior outline path (theme.outline), managed by syncOutlinePath.
let outlinePathEl: SVGPathElement | null = null;
let hoveredEl: SVGPathElement | null = null;
// Paths currently styled as focused. Tracked separately from hover so the
// two states compose: hovering a focused path keeps the highlight on
// un-hover, and clearing focus while still hovering keeps the hover style.
// Maps each focused base-geoType path to the FocusItem that styled it so
// a repeat focus with different styling can re-apply without diffing the
// attribute set manually.
const focusedPathStyles = new Map<SVGPathElement, FocusItem>();
// Cross-geoType focus items render as standalone outline paths layered on
// top of the base map. Keyed by `${geoType}:${id}` so we can diff add /
// remove / restyle on each applyFocus. `strokeWidth` (visual CSS px) is
// kept alongside so applyStrokeScale can re-compensate custom widths.
const overlayPathEls = new Map<
  string,
  { el: SVGPathElement; strokeWidth?: number }
>();

// ─── Canvas renderer state (renderer="canvas") ───────────────────────────
// The svg stays as the transparent interaction/zoom surface; the canvas
// underneath paints the scene. Plain module state, mutated imperatively —
// same rationale as the path maps above.
const isCanvas = computed(() => props.renderer === "canvas");
const canvasRef = ref<HTMLCanvasElement | null>(null);
let scene: CanvasScene | null = null;
let pickingCanvas: HTMLCanvasElement | null = null;
let pickingCtx: CanvasRenderingContext2D | null = null;
let canvasHoveredId: string | null = null;
const canvasFocused = new Map<string, CanvasHighlightItem>();
let canvasOverlays: CanvasOverlayItem[] = [];
let redrawFrame = 0;
let overlayLayoutFrame = 0;
// xMidYMid-meet letterbox offsets (CSS px) inside the svg/canvas box,
// tracked by the resize observer alongside viewScale.
let meetOffsetX = 0;
let meetOffsetY = 0;

let isZooming = false;
// Hover is also suppressed for a trailing settle window around window
// resizes: after each relayout the browser re-dispatches synthetic mouse
// events at the last cursor position, which re-showed the tooltip between
// the per-event dismissals — a visible flicker through a drag-resize. Long
// enough to bridge the gap between discrete resize ticks.
const VIEWPORT_SETTLE_MS = 200;
let viewportSettleTimer = 0;
let isViewportSettling = false;
function suppressHoverUntilSettled() {
  isViewportSettling = true;
  window.clearTimeout(viewportSettleTimer);
  viewportSettleTimer = window.setTimeout(() => {
    viewportSettleTimer = 0;
    isViewportSettling = false;
  }, VIEWPORT_SETTLE_MS);
}
let tooltipObserver: ResizeObserver | null = null;
const lastTooltipSize = { width: 0, height: 0 };
let lastPointer: { x: number; y: number } | null = null;
let tooltipVisible = false;
let zoomBehavior: ReturnType<typeof d3Zoom<SVGSVGElement, unknown>> | null =
  null;
// True while the transform is away from identity.
const isZoomed = ref(false);
// Current zoom scale — drives the +/− buttons' disabled states and the
// stroke-width compensation in applyStrokeScale.
const scaleK = ref(1);
// How much the browser scales the canonical viewBox to fit the container
// (rendered CSS width / CANONICAL_WIDTH). Tracked by a ResizeObserver so
// stroke widths can stay visually constant without `vector-effect:
// non-scaling-stroke` (see applyStrokeScale).
const viewScale = ref(1);
// The svg's rendered box: what an export captures, and what the expanded
// toolbar's size fields show.
const svgBoxSize = ref({ width: 0, height: 0 });
// The first *zoom* is what activates the pan/zoom interaction — plain
// clicks/taps only select. Latched true the first time the transform
// leaves identity (double-click, double-tap/pinch zoom, +/− press, or a
// programmatic focus zoom) and sticky except in the inline touch flow,
// where reset restores the pre-zoom static mode by clearing it.
const hasZoomed = ref(false);
// `zoom-mode="scroll"`: no activation step at all — the map owns wheel,
// drag, and touch gestures from the start (for full-page experiences).
const isScrollMode = computed(() => props.zoomMode === "scroll");
// Inline touch gestures (one-finger pan, pinch-to-continue) go to the map
// instead of the page: always in scroll mode, and — with tap-to-expand
// opted out — once the first zoom has activated the interaction.
const touchGesturesInline = computed(
  () =>
    props.zoom &&
    (isScrollMode.value || (!props.touchExpand && hasZoomed.value)),
);
// rAF-throttled cursor coords for moveTooltip; we coalesce many mousemove
// events into one transform write per animation frame.
let pendingMoveX = 0;
let pendingMoveY = 0;
let pendingMoveFrame = 0;

// Touch tap-to-select. Touch devices get no synthesized-click guarantee
// (iOS treats the first tap on a hover target as a hover, and the d3-zoom
// touch listeners can swallow the synthetic click), so we resolve taps from
// the raw touch events ourselves. A gesture counts as a tap when a single
// finger lifts close to where it landed, soon after — anything longer or
// draggier is a pan/long-press and is left to d3-zoom.
const TAP_SLOP = 10; // px of movement allowed between touchstart and touchend
const TAP_MAX_MS = 600; // longer presses aren't taps
let tapStart: {
  x: number;
  y: number;
  time: number;
  featId: string | null;
  pointId: string | null;
} | null = null;

// Click/tap-vs-double: with the zoom interaction on, a click or tap can be
// the first half of a double-click/double-tap zoom, so selection defers by
// this window and the second click/tap cancels it.
const CLICK_SELECT_DELAY_MS = 250;
let pendingSelectTimer = 0;

// Double-tap detection for the inline touch map (the zoom gesture there).
// Two taps landing this close together within the select-defer window
// count as one double tap.
const DOUBLE_TAP_SLOP = 30;
let lastTap: { x: number; y: number; time: number } | null = null;

function setupInteraction() {
  const svg = svgRef.value;
  if (!svg) return;
  // Tap handling is wired on every device, on the svg itself so taps on the
  // map background (not just feature paths) can expand the touch map.
  // `touchend` is non-passive so a confirmed tap can preventDefault and
  // suppress the compatibility click/hover the browser would otherwise
  // synthesize (the double-fire and iOS first-tap-hover sources).
  // Must run before setupZoom(): d3-zoom stopImmediatePropagation()s
  // touch events once its filter passes, which would starve these.
  svg.addEventListener("touchstart", onTouchStart, { passive: true });
  svg.addEventListener("touchend", onTouchEnd);
  svg.addEventListener("touchcancel", onTouchCancel, { passive: true });
  setupPointerInteraction();
  setupKeyboardInteraction();
}

// Mouse delegation is the backend-dependent half (per-feature elements in
// svg mode, per-move picking in canvas mode), split out so a runtime
// `renderer` flip re-wires only it — the touch listeners above stay put,
// keeping their registered-before-d3-zoom order.
function setupPointerInteraction() {
  const svg = svgRef.value;
  const g = mapGroupRef.value;
  if (!svg || !g) return;
  // Continuous hover tracking stays off on touch (stroke-width churn
  // degrades zoom/pan); taps provide the one-shot hover + tooltip instead
  // (see touchHover).
  if (isTouchDevice()) return;
  // Points are hit-tested from the svg, ahead of the feature handlers
  // below: registered first and in the capture phase, so a point has
  // claimed its event by the time a feature handler sees it.
  for (const type of POINT_POINTER_EVENTS) {
    svg.addEventListener(type, onPointPointer, true);
  }
  svg.addEventListener("mouseleave", onPointLeave);
  if (isCanvas.value) {
    // No per-feature elements to delegate to — clicks resolve through the
    // picking canvas and hover through per-mousemove picking on the svg.
    svg.addEventListener("click", onDelegatedEvent);
    svg.addEventListener("mousemove", onCanvasMouseMove);
    svg.addEventListener("mouseleave", onCanvasMouseLeave);
    return;
  }
  g.addEventListener("click", onDelegatedEvent);
  g.addEventListener("mouseover", onDelegatedEvent);
  g.addEventListener("mousemove", onDelegatedMouseMove);
  g.addEventListener("mouseout", onDelegatedMouseOut);
}

function teardownPointerInteraction() {
  const svg = svgRef.value;
  const g = mapGroupRef.value;
  if (svg) {
    for (const type of POINT_POINTER_EVENTS) {
      svg.removeEventListener(type, onPointPointer, true);
    }
    svg.removeEventListener("mouseleave", onPointLeave);
    svg.removeEventListener("click", onDelegatedEvent);
    svg.removeEventListener("mousemove", onCanvasMouseMove);
    svg.removeEventListener("mouseleave", onCanvasMouseLeave);
  }
  if (!g) return;
  g.removeEventListener("click", onDelegatedEvent);
  g.removeEventListener("mouseover", onDelegatedEvent);
  g.removeEventListener("mousemove", onDelegatedMouseMove);
  g.removeEventListener("mouseout", onDelegatedMouseOut);
}

function teardownInteraction() {
  const svg = svgRef.value;
  if (svg) {
    svg.removeEventListener("touchstart", onTouchStart);
    svg.removeEventListener("touchend", onTouchEnd);
    svg.removeEventListener("touchcancel", onTouchCancel);
  }
  teardownPointerInteraction();
  teardownKeyboardInteraction();
}

// Scroll / resize don't reliably emit mouseout on the underlying path even
// though the cursor's relationship to the map has changed — the tooltip
// would otherwise get stuck at its old `position: fixed` coordinates.
// Only scrollers that contain the map move it: a side panel scrolling on its
// own (VitePress 2 smooth-scrolls its outline) must not dismiss the tooltip.
function dismissOnViewportChange(e: Event) {
  const target = e.target;
  const container = containerRef.value;
  if (target instanceof Node && container && !target.contains(container)) {
    return;
  }
  // Focusing a feature can scroll it into view; its tooltip follows it
  // there, where a pointer's would be stale.
  if (keyboardHoverId != null && tooltipVisible) {
    const anchor = featureClientAnchor(keyboardHoverId);
    if (anchor) {
      lastPointer = anchor;
      applyTooltipPosition(anchor.x, anchor.y);
      return;
    }
  }
  if (keyboardPointId != null && tooltipVisible) {
    const anchor = pointClientAnchor(keyboardPointId);
    if (anchor) {
      lastPointer = anchor;
      applyTooltipPosition(anchor.x, anchor.y);
      return;
    }
  }
  clearHover();
}

// Window resizes additionally suppress hover for the settle window: unlike
// a scroll (where the next real mouse event is legitimate hover intent),
// the cursor is pinned to the window edge for the whole drag, so any mouse
// event arriving mid-resize is a synthetic re-fire. Scoped to the window
// resize listener only — the svg ResizeObserver also fires on mount and
// fullscreen toggles, where suppression would swallow an immediate
// deliberate hover (a single programmatic move never re-fires, so there
// would be no recovery).
function dismissOnWindowResize() {
  suppressHoverUntilSettled();
  clearHover();
}

// Tracks the svg's rendered width so applyStrokeScale can compensate
// stroke widths for the viewBox-to-CSS scale. Fires on container resizes
// only — cheap, and the map itself never relayouts on zoom/pan.
let svgResizeObserver: ResizeObserver | null = null;

onMounted(() => {
  // Order is load-bearing: once its filter passes (zoom activated /
  // expanded), d3-zoom calls stopImmediatePropagation() on touchstart and
  // touchend. Same-element listeners run in registration order, so our
  // tap listeners must be registered BEFORE d3-zoom's or taps (selection,
  // tooltips) go dead the moment the map owns touch gestures.
  setupInteraction();
  setupZoom();
  rebuildPaths();
  applyFocus();
  scheduleOverlayLayout();
  attachTooltipObserver();
  if (svgRef.value && typeof ResizeObserver !== "undefined") {
    svgResizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect?.width) return;
      svgBoxSize.value = { width: rect.width, height: rect.height };
      // Replicate preserveAspectRatio="xMidYMid meet": a uniform scale to
      // fit, centered — the letterbox offsets matter in fullscreen, where
      // the svg box no longer matches the viewBox aspect ratio.
      const s = rect.height
        ? Math.min(rect.width / width.value, rect.height / height.value)
        : rect.width / width.value;
      viewScale.value = s;
      meetOffsetX = (rect.width - s * width.value) / 2;
      meetOffsetY = rect.height ? (rect.height - s * height.value) / 2 : 0;
      // A map mounted without layout (hidden tab/panel) resolved its theme
      // to constants; the first real layout is the moment to retry.
      mapTheme.ensureResolved();
      if (isCanvas.value) {
        resizeCanvasSurface(rect.width, rect.height);
      } else {
        applyStrokeScale();
      }
      // The overlay layers read the meet offsets (plain module state, not
      // reactive) for their letterbox-aware viewport and pin — a resize can
      // change the offsets without changing viewScale, so re-place here
      // rather than relying on the viewScale watcher alone.
      if (hasOverlay.value) scheduleOverlayLayout();
    });
    svgResizeObserver.observe(svgRef.value);
  }
  if (isCanvas.value) armDprListener();
  window.addEventListener("scroll", dismissOnViewportChange, {
    passive: true,
    capture: true,
  });
  window.addEventListener("resize", dismissOnWindowResize, { passive: true });
});

onUnmounted(() => {
  listenForTooltipEscape(false);
  tooltipObserver?.disconnect();
  svgResizeObserver?.disconnect();
  dprQuery?.removeEventListener("change", onDprChange);
  if (pendingMoveFrame) cancelAnimationFrame(pendingMoveFrame);
  if (redrawFrame) cancelAnimationFrame(redrawFrame);
  if (overlayLayoutFrame) cancelAnimationFrame(overlayLayoutFrame);
  window.clearTimeout(pendingSelectTimer);
  window.clearTimeout(viewportSettleTimer);
  if (crispResizeTimer) window.clearTimeout(crispResizeTimer);
  teardownZoom();
  teardownInteraction();
  window.removeEventListener("scroll", dismissOnViewportChange, {
    capture: true,
  });
  window.removeEventListener("resize", dismissOnWindowResize);
});

function setupZoom() {
  if (!svgRef.value || !mapGroupRef.value) return;

  const svg = select(svgRef.value);
  zoomBehavior = d3Zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, maxScale.value])
    // d3-zoom swallows the click after any mousedown→mouseup movement
    // beyond this distance. The default of 0 makes clicks unreliable the
    // moment drag-pan is live (a pixel of hand jitter reads as a drag),
    // so allow a few pixels of slack.
    .clickDistance(6)
    .on("start", () => {
      isZooming = true;
    })
    .on("zoom", (event) => {
      // Cleared here, not on gesture start: a plain mousedown opens a
      // gesture once drag-pan is live, and hiding the tooltip on every
      // click press felt broken. The tooltip only needs to go once the
      // map actually moves under the cursor.
      clearHover();
      if (isCanvas.value) {
        // Frames blit + progressively sharpen via the render pipeline.
        requestRedraw();
      } else if (mapGroupRef.value) {
        mapGroupRef.value.setAttribute("transform", event.transform);
      }
      const t = event.transform;
      scaleK.value = t.k;
      applyStrokeScale();
      // The overlay layers live outside the zoomed group, so re-place
      // them against the new transform (constant on-screen size, labels
      // re-decluttered / re-fit).
      if (hasOverlay.value) scheduleOverlayLayout();
      isZoomed.value = t.k !== 1 || t.x !== 0 || t.y !== 0;
      if (isZoomed.value) hasZoomed.value = true;
    })
    .on("end", () => {
      isZooming = false;
      // DC-enlargement picking updates are deferred through gestures.
      if (dcPickingStale) rebuildDcPicking();
      // Sharpen after gestures: an idle-view frame starts a base refresh.
      if (isCanvas.value) requestRedraw();
    });

  // Dynamic filter deciding which pointer gestures d3-zoom may handle —
  // re-evaluated per event, so mode/activation changes never require
  // tearing down the zoom behavior. Programmatic `.transform()` calls
  // (focus zoom, the +/− controls, reset) bypass it entirely. Scroll mode
  // skips every gate; otherwise, per gesture:
  //  - wheel: only while the map fills the window (body scroll is locked
  //    there, so there's no page scroll to hijack);
  //  - dblclick: desktop's activation + zoom-in gesture (touch uses taps);
  //  - mousedown (drag-pan): once activated or while filling the window;
  //  - touchstart (pan/pinch): while filling the window, or inline once
  //    `touchGesturesInline` says the map owns touch gestures.
  zoomBehavior.filter((event) => {
    if (!props.zoom) return false;
    if (!isScrollMode.value) {
      const expanded = fullscreen.isFullscreen.value;
      switch (event.type) {
        case "wheel":
          if (!expanded) return false;
          break;
        case "dblclick":
          if (isTouchDevice()) return false;
          break;
        case "mousedown":
          if (!expanded && !hasZoomed.value) return false;
          break;
        case "touchstart":
          if (!expanded && !touchGesturesInline.value) {
            // In-place touch mode: a pinch (second finger) is itself the
            // zoom entry gesture; single-finger drags stay with the page
            // until the first zoom.
            const pinchEntry =
              !props.touchExpand &&
              props.zoomMode !== "scroll" &&
              (event as TouchEvent).touches.length >= 2;
            if (!pinchEntry) return false;
          }
          break;
      }
    }
    // Mirror d3-zoom's default rejections (ctrl-click, non-primary
    // buttons); ctrl+wheel is trackpad pinch, so it stays allowed.
    return (!event.ctrlKey || event.type === "wheel") && !event.button;
  });

  svg.call(zoomBehavior);
}

function teardownZoom() {
  if (svgRef.value && zoomBehavior) {
    select(svgRef.value).on(".zoom", null);
    zoomBehavior = null;
  }
}

// Resolved focus item: ties a user-supplied FocusItem to the actual
// GeoJSON feature it refers to plus a stable cross-geoType cache key.
interface ResolvedFocus {
  item: FocusItem;
  geoType: GeoType;
  feature: ChoroplethFeature;
  /** Stable key for overlay-path lifecycle: `${geoType}:${featureId}` */
  key: string;
}

function resolveFocusItems(items: FocusItem[]): ResolvedFocus[] {
  const lookups = featuresByGeoType.value;
  const nameLookups = nameToIdByGeoType.value;
  const out: ResolvedFocus[] = [];
  for (const item of items) {
    const geoType = levelOfItem(item.geoType);
    const lookup = lookups.get(geoType);
    if (!lookup) continue;
    let f = lookup.get(item.id);
    if (!f) {
      // Name fallback in the item's own geoType.
      const id = nameLookups.get(geoType)?.get(item.id);
      if (id) f = lookup.get(id);
    }
    if (!f) continue;
    out.push({ item, geoType, feature: f, key: `${geoType}:${String(f.id)}` });
  }
  return out;
}

// Click-to-toggle uses only the base-geoType focus ids — clicks on
// overlay paths are blocked by pointer-events: none.
function focusedBaseIds(items: FocusItem[]): Set<string> {
  const out = new Set<string>();
  for (const r of resolveFocusItems(items)) {
    if (r.geoType === props.geoType) out.add(String(r.feature.id));
  }
  return out;
}

// Duration (ms) of focus zoom-in and Reset-button zoom-out transitions.
// Initial mount applies instantly; clearing focus is a no-op on the
// transform (the reset button is the only path back to identity).
const FOCUS_ANIM_MS = 450;
// Tracks whether applyFocus has been called once — initial mount apply
// is instant, subsequent focus-in calls animate.
let focusApplied = false;

function applyFocus() {
  if (!svgRef.value || !zoomBehavior) return;
  const resolved = resolveFocusItems(normalizedFocus.value);

  // Split into items that live in the base geoType (decorate the
  // existing path) and items that need their own overlay path.
  const baseResolved = resolved.filter((r) => r.geoType === props.geoType);
  const overlayResolved = resolved.filter((r) => r.geoType !== props.geoType);

  if (isCanvas.value) {
    // Canvas backend: highlights and overlays are just draw state.
    canvasFocused.clear();
    for (const r of baseResolved) {
      canvasFocused.set(String(r.feature.id), r.item);
    }
    const generator = pathGenerator.value;
    canvasOverlays = overlayResolved.flatMap((r) => {
      const d = generator(r.feature);
      if (!d) return [];
      return [
        {
          path: new Path2D(d),
          stroke: r.item.stroke ?? "#fff",
          strokeWidth: r.item.strokeWidth,
          style: r.item.style,
        },
      ];
    });
    markBaseDirty();
    requestRedraw();
  } else {
    // Diff base-geoType highlights, keyed by path element so we can
    // restyle on style change without churning unrelated paths.
    const nextBaseStyles = new Map<SVGPathElement, FocusItem>();
    for (const r of baseResolved) {
      const p = pathsByFeatureId.get(String(r.feature.id));
      if (p) nextBaseStyles.set(p, r.item);
    }
    for (const [p] of focusedPathStyles) {
      if (nextBaseStyles.has(p) || p === hoveredEl) continue;
      restoreDefaultStroke(p);
    }
    for (const [p, item] of nextBaseStyles) {
      const prev = focusedPathStyles.get(p);
      const unchanged =
        prev != null &&
        prev.style === item.style &&
        prev.stroke === item.stroke &&
        prev.strokeWidth === item.strokeWidth;
      if (unchanged && p !== hoveredEl) continue; // already styled
      if (p !== hoveredEl) applyHighlightStroke(p, item);
    }
    focusedPathStyles.clear();
    for (const [p, item] of nextBaseStyles) focusedPathStyles.set(p, item);

    // Cross-geoType outlines render as non-interactive paths on top of
    // the base layer.
    syncOverlayPaths(overlayResolved);
  }

  // Clearing focus doesn't touch the zoom transform — the user keeps
  // whatever pan/zoom they had. Only the reset button snaps back to
  // identity. Drop the highlight + tooltip and we're done.
  if (resolved.length === 0) {
    focusApplied = true;
    clearHover();
    return;
  }

  // Highlight-only mode: the strokes + overlays above are applied; skip the
  // pan/zoom transform so the current view stays put (click-to-select).
  if (props.focusZoom === false) {
    focusApplied = true;
    return;
  }

  const svg = select(svgRef.value);
  // Always cancel any in-flight transition first — d3-transition queues
  // same-named transitions rather than replacing them, so rapid focus
  // changes would otherwise chain animations end-to-end.
  svg.interrupt();
  // First apply (initial mount) is instant; subsequent focus-in animates.
  const animate = focusApplied;
  focusApplied = true;

  // Combined bounding box over every resolved feature (regardless of
  // geoType) so multi-layer focus zooms to fit them all.
  const [[x0, y0], [x1, y1]] = pathGenerator.value.bounds({
    type: "FeatureCollection",
    features: resolved.map((r) => r.feature),
  });
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const k = props.focusZoomLevel;
  const target = zoomIdentity
    .translate(width.value / 2 - k * cx, height.value / 2 - k * cy)
    .scale(k);

  // Tooltip target: prefer the first base-geoType item (overlay paths
  // are non-interactive and don't carry tooltip data). Falls back to
  // skipping the tooltip entirely when only overlays are focused.
  const tooltipTarget = baseResolved[0]?.feature ?? null;
  const showFocusTooltip = () => {
    if (!hasInteractiveTooltip.value || !tooltipTarget) return;
    const firstId = String(tooltipTarget.id);
    // Read positions *after* the transform commits so the tooltip lands
    // at the focused feature's on-screen position.
    if (isCanvas.value) {
      const anchor = featureClientAnchor(firstId);
      if (anchor) showTooltip(firstId, anchor.x, anchor.y);
      return;
    }
    const pathEl = pathsByFeatureId.get(firstId);
    if (!pathEl) return;
    const rect = pathEl.getBoundingClientRect();
    showTooltip(
      firstId,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
  };

  if (animate) {
    // d3-zoom + d3-transition: `transition.call(zoomBehavior.transform,
    // target)` interpolates the transform smoothly, firing the zoom
    // callback per frame so pan + scale animate together. Hide any prior
    // tooltip up front so it doesn't track the moving viewport; re-show
    // once the new target is reached.
    hideTooltip();
    svg
      .transition()
      .duration(FOCUS_ANIM_MS)
      .call(zoomBehavior.transform, target)
      .on("end", showFocusTooltip);
  } else {
    zoomBehavior.transform(svg, target);
    showFocusTooltip();
  }
}

function syncOverlayPaths(items: ResolvedFocus[]) {
  const g = overlayGroupRef.value;
  if (!g) return;

  const nextKeys = new Set(items.map((i) => i.key));
  for (const [key, entry] of overlayPathEls) {
    if (!nextKeys.has(key)) {
      entry.el.remove();
      overlayPathEls.delete(key);
    }
  }

  const generator = pathGenerator.value;
  // Overlay strokes need extra weight: they paint on top of the base map
  // and the (optional) state-borders mesh, so a stroke that matches the
  // in-place focused base path's weight would visually merge with the
  // layers underneath. The default width lives on the overlay *group*;
  // per-item `strokeWidth` overrides are written per path — both
  // compensated by applyStrokeScale.
  for (const { item, feature: f, key } of items) {
    let entry = overlayPathEls.get(key);
    if (!entry) {
      const el = document.createElementNS(SVG_NS, "path") as SVGPathElement;
      el.setAttribute("d", generator(f) ?? "");
      el.setAttribute("fill", "none");
      el.setAttribute("pointer-events", "none");
      el.setAttribute("stroke-linejoin", "round");
      el.setAttribute("class", "focus-overlay");
      g.appendChild(el);
      entry = { el };
      overlayPathEls.set(key, entry);
    }
    entry.strokeWidth = item.strokeWidth;
    // White contrasts cleanly against the (typically dark) data-colored
    // fill; callers can override per-item via `FocusItem.stroke`.
    entry.el.setAttribute("stroke", item.stroke ?? "#fff");
    applyDasharray(entry.el, item.style);
  }
  applyStrokeScale();
}

function resetZoom() {
  if (!svgRef.value || !zoomBehavior) return;
  // Reset both the zoom transform AND any active focus. The watcher's
  // applyFocus call (post-flush) only tears down the highlight strokes
  // now; this transition handles the actual zoom-out animation.
  if (normalizedFocus.value.length > 0) emit("update:focus", null);
  const svg = select(svgRef.value);
  svg.interrupt();
  hideTooltip();
  // In the inline touch flow (no tap-to-expand step), reset restores the
  // pre-zoom mode: once the zoom-out lands, deactivate so the page gets
  // touch scrolling back and the zoom hint returns. Desktop stays
  // activated (sticky), and inside fullscreen the ✕ handles leaving.
  const deactivate =
    isTouchDevice() && !fullscreen.isFullscreen.value && !isScrollMode.value;
  const transition = svg
    .transition()
    .duration(FOCUS_ANIM_MS)
    .call(zoomBehavior.transform, zoomIdentity);
  if (deactivate) {
    transition.on("end", () => {
      hasZoomed.value = false;
    });
  }
}

// Ceiling always spans focusZoomLevel and at least the standard 12× so the
// user can zoom further in/out of a focused view. Programmatic
// `.transform()` calls are clamped to this range too.
const maxScale = computed(() => Math.max(12, props.focusZoomLevel));

// Scale factor per +/− press and per desktop double-click (d3's built-in).
const ZOOM_STEP = 2;

// The +/−/reset controls — only ever shown while zooming is enabled. On
// desktop they're always present (pressing + is itself an activation
// path). On touch they render inline only when the inline map is (or can
// become) interactive (scroll mode / in-place tap zoom), plus always in
// the expanded view. With `zoom: false` the map never shows them; a
// parent driving `focus` owns its own way back.
const showZoomControls = computed(
  () =>
    props.zoom &&
    (isTouchDevice()
      ? fullscreen.isFullscreen.value ||
        isScrollMode.value ||
        !props.touchExpand
      : true),
);

// Drag-pan cursor affordance — desktop only, once drag-pan is available.
const isPannable = computed(
  () =>
    props.zoom &&
    !isTouchDevice() &&
    (isScrollMode.value || hasZoomed.value || fullscreen.isFullscreen.value),
);

// Grey affordance line shown while the zoom gesture is still the way in:
// on desktop until the first zoom (the controls take over from there), on
// touch whenever the inline map is showing (with tap-to-expand) or until
// the first in-place zoom (without). Never while fullscreen or in scroll
// mode — those are already interactive.
const showZoomHint = computed(
  () =>
    props.zoom &&
    props.zoomHint &&
    !isScrollMode.value &&
    !fullscreen.isFullscreen.value &&
    ((isTouchDevice() && props.touchExpand) || !hasZoomed.value),
);
const zoomHintText = computed(() =>
  isTouchDevice() ? "Double tap to zoom" : "Double click to zoom",
);

// Inline style for the map svg. `touch-action: none` hands pan/pinch to
// d3-zoom (and blocks scroll chaining) wherever touch gestures belong to
// the map. `will-change: transform` gives the svg its own compositor
// layer while the interaction is live — without it WebKit repaints the
// surrounding page layer on every zoom/pan frame (~10× slower on iOS).
// Scoped to active maps so a page of static maps doesn't pay a raster
// layer apiece.
const svgStyle = computed(() => {
  const style: Record<string, string> = {};
  const exportSize = fullscreen.exportSize.value;
  if (exportSize) {
    // Expanded at a set size: the map's box is that size exactly, in place
    // of the stretch-to-fill rule.
    style.width = `${exportSize.width}px`;
    style.height = `${exportSize.height}px`;
    style.flex = "none";
  }
  if (fullscreen.isFullscreen.value || touchGesturesInline.value) {
    style["touch-action"] = "none";
  } else if (props.zoom && !isScrollMode.value && isTouchDevice()) {
    // Inline, pre-zoom: keep page panning but claim the zoom gestures.
    // `manipulation` suppresses the browser's double-tap zoom (the expand
    // gesture); in-place mode also blocks browser pinch-zoom so a pinch
    // reaches d3-zoom as the entry gesture.
    style["touch-action"] = props.touchExpand ? "manipulation" : "pan-x pan-y";
  }
  if (
    hasZoomed.value ||
    fullscreen.isFullscreen.value ||
    (props.zoom && (isScrollMode.value || isTouchDevice()))
  ) {
    // Touch maps get the layer up front, not just once zoomed: a tap
    // restyles a feature path, and without the layer WebKit repaints the
    // surrounding page layer (~200ms per mutation on the HSA map — taps
    // felt sluggish inline while fullscreen, already layered, was fast).
    style["will-change"] = "transform";
  }
  return Object.keys(style).length ? style : undefined;
});

function zoomBy(factor: number) {
  if (!svgRef.value || !zoomBehavior) return;
  const svg = select(svgRef.value);
  svg.interrupt();
  hideTooltip();
  // scaleBy centers on the viewBox extent's midpoint; scaleExtent clamps.
  svg.transition().duration(250).call(zoomBehavior.scaleBy, factor);
}

// Zoom level a tap zooms to (expanding or in place).
const TAP_ZOOM_SCALE = 2;

// client → canonical viewBox coordinates via the svg's CTM (which covers
// viewBox scaling, letterboxing, and pinch-zoom quirks). Falls back to a
// rect-proportional mapping when the CTM is unavailable (non-rendering
// test DOMs).
function clientToViewBox(
  clientX: number,
  clientY: number,
): [number, number] | null {
  const svgEl = svgRef.value;
  if (!svgEl) return null;
  let ctm: DOMMatrix | null = null;
  try {
    ctm = svgEl.getScreenCTM();
  } catch {
    ctm = null;
  }
  if (ctm) {
    const inv = ctm.inverse();
    return [
      inv.a * clientX + inv.c * clientY + inv.e,
      inv.b * clientX + inv.d * clientY + inv.f,
    ];
  }
  const rect = svgEl.getBoundingClientRect();
  const sx = rect.width ? width.value / rect.width : 1;
  const sy = rect.height ? height.value / rect.height : 1;
  return [(clientX - rect.left) * sx, (clientY - rect.top) * sy];
}

// Target transform for a tap: TAP_ZOOM_SCALE× centered on the tapped
// point. Falls back to the map center when the point can't be resolved.
function tapZoomTransform(clientX: number, clientY: number): ZoomTransform {
  const svgEl = svgRef.value!;
  const k = TAP_ZOOM_SCALE;
  let mx = width.value / 2;
  let my = height.value / 2;
  const p = clientToViewBox(clientX, clientY);
  if (p) [mx, my] = zoomTransform(svgEl).invert(p);
  return zoomIdentity
    .translate(width.value / 2 - k * mx, height.value / 2 - k * my)
    .scale(k);
}

function animateZoomTo(target: ZoomTransform) {
  if (!svgRef.value || !zoomBehavior) return;
  const svg = select(svgRef.value);
  svg.interrupt();
  svg.transition().duration(FOCUS_ANIM_MS).call(zoomBehavior.transform, target);
}

// Tap on the inline touch map: expand to fill the window, then zoom in
// centered on the tapped point once the expanded layout has committed.
function enterTouchZoom(clientX: number, clientY: number) {
  if (!svgRef.value || !zoomBehavior) return;
  // Resolve the tapped point to map coords before the layout changes.
  const target = tapZoomTransform(clientX, clientY);
  fullscreen.enter();
  nextTick(() => animateZoomTo(target));
}

// `touchExpand: false`: the first tap zooms the inline map in place
// instead of expanding it (the touch analogue of desktop double-click).
function zoomInPlaceAt(clientX: number, clientY: number) {
  if (!svgRef.value || !zoomBehavior) return;
  animateZoomTo(tapZoomTransform(clientX, clientY));
}

// `focusZoomLevel` only affects scaleExtent + the next focus apply. The
// d3-zoom filter reads `props.zoom` and the activation state dynamically,
// so we don't need to tear down zoom on those changes.
watch(
  () => props.focusZoomLevel,
  () => {
    if (zoomBehavior) {
      zoomBehavior.scaleExtent([1, maxScale.value]);
    }
    applyFocus();
  },
);

// Switching the scoped `state` refits the projection to a different region,
// so any leftover pan/zoom transform would leave the new map off-center.
// Reset it instantly (no animation) when the region changes.
watch(
  () => props.state,
  () => {
    if (!svgRef.value || !zoomBehavior) return;
    const svg = select(svgRef.value);
    svg.interrupt();
    zoomBehavior.transform(svg, zoomIdentity);
  },
);

// Canonical internal coordinate system. All layout (projection, legend,
// title) is computed at this size; the SVG's viewBox makes the browser
// scale the entire canvas to whatever the container provides, so there's no
// JS work on container resize. `props.width` / `props.height`, when set,
// drive the rendered SVG element size but not these canonical coords.
const CANONICAL_WIDTH = 1000;
const aspectRatio = computed(() => {
  if (props.width && props.height) return props.height / props.width;
  return 0.625;
});
const width = computed(() => CANONICAL_WIDTH);
const height = computed(() => CANONICAL_WIDTH * aspectRatio.value);

// Layout is fluid: the wrapper fills its parent's width and the SVG fills
// the wrapper via CSS. `props.width` / `props.height`, when both are
// passed, only shape the viewBox aspect ratio — they don't pin a display
// size, so the map always scales to the available width without overflow.

type NamedGeometry = GeometryCollection<{ name: string }>;
type StatesTopo = Topology<{ states: NamedGeometry }>;
type CountiesTopo = Topology<{
  counties: NamedGeometry;
  states: NamedGeometry;
}>;

type StateFeature = GeoJSON.Feature<GeoJSON.Geometry | null, { name?: string }>;

// ─── Single-state scoping (`state` prop) ─────────────────────────────────
//
// Resolved directly from the topology's `states` object (not from
// featuresByGeoType) so it stays free of the featuresGeo → featuresById →
// featuresByGeoType chain — that chain reads `stateFips`, so depending on it
// here would form a reactive cycle.
const statesFeatures = computed<StateFeature[]>(() => {
  const topo = usTopology.value as unknown as
    { objects?: { states?: NamedGeometry } } | undefined;
  const statesObj = topo?.objects?.states;
  if (!statesObj) return [];
  return featuresOf(topo as unknown as Topology, statesObj) as StateFeature[];
});

/** The features of a topology object, whichever shape `feature()` returns. */
function featuresOf(topo: Topology, obj: GeometryObject): GeoJSON.Feature[] {
  const fc = feature(topo, obj);
  return fc.type === "FeatureCollection" ? fc.features : [fc];
}

// Mesh predicates: the edges shared by two different geometries (interior
// borders) and the edges used by exactly one (the exterior).
const sharedEdges = (a: GeometryObject, b: GeometryObject) => a !== b;
const exteriorEdges = (a: GeometryObject, b: GeometryObject) => a === b;

// 2-digit FIPS for the active `state` prop, or null when unset/unresolved.
const stateFips = computed<string | null>(() => {
  if (isGeneric.value) return null;
  const s = props.state?.trim();
  if (!s) return null;
  if (/^\d{1,2}$/.test(s)) return s.padStart(2, "0");
  const match = statesFeatures.value.find((f) => f.properties?.name === s);
  return match?.id != null ? String(match.id).padStart(2, "0") : null;
});

// The single state's GeoJSON feature — drives the outline path and the
// projection fit in single-state mode.
const stateOutlineFeature = computed<StateFeature | null>(() => {
  const fips = stateFips.value;
  if (!fips) return null;
  return (
    statesFeatures.value.find((f) => String(f.id).padStart(2, "0") === fips) ??
    null
  );
});

watch(
  () => [props.state, stateFips.value] as const,
  ([state, fips]) => {
    if (!isGeneric.value && state && state.trim() && !fips) {
      console.warn(
        `[ChoroplethMap] state="${state}" matched no state name or FIPS code; rendering the full map.`,
      );
    }
  },
  { immediate: true },
);

// The county-to-HSA tables come from the consumer (`hsaMapping`), never from
// an import here: a dynamic import still lands in an IIFE build, and only
// HSA maps need the ~25 KB gzipped chunk.
const hsaTables = computed(() => props.hsaMapping ?? null);
const needsHsaMapping = computed(() => {
  if (isGeneric.value) return false;
  if (props.geoType === "hsas" || props.dataGeoType === "hsas") return true;
  // A mixed-level row can pull HSAs in (`data[].geoType`), and any state
  // override on an HSA base map needs the table to place its features.
  if (props.data?.some((d) => d.geoType === "hsas")) return true;
  // The HSA-borders mesh groups counties by the table even when nothing
  // else on the map is HSA-shaped.
  if (
    resolvedTheme.value.hsaBorders &&
    (props.geoType === "counties" || props.geoType === "states")
  ) {
    return true;
  }
  const focus = props.focus;
  if (!focus) return false;
  const items = Array.isArray(focus) ? focus : [focus];
  return items.some((f) => typeof f !== "string" && f.geoType === "hsas");
});
const hsaGeometryPending = computed(
  () => needsHsaMapping.value && hsaTables.value == null,
);
let warnedHsaMapping = false;
watch(
  hsaGeometryPending,
  (pending) => {
    if (!pending || warnedHsaMapping) return;
    warnedHsaMapping = true;
    console.warn(
      '[ChoroplethMap] this map uses HSAs but has no `hsa-mapping`: import { fipsToHsa, hsaNames } from "@cfasim-ui/charts/hsa-mapping" and pass { fipsToHsa, hsaNames }. The HSA geometry stays hidden until it arrives.',
    );
  },
  { immediate: true },
);

const hsaFeaturesGeo = computed(() => {
  const mod = hsaTables.value;
  if (!mod) return { type: "FeatureCollection" as const, features: [] };
  const { fipsToHsa, hsaNames } = mod;
  const topo = usTopology.value as unknown as
    (CountiesTopo & { objects?: { hsas?: GeometryCollection } }) | undefined;
  const scopeFips = stateFips.value;

  // Fast path: a pre-merged HSA topology (@cfasim-ui/charts/us-hsa-topology)
  // carries an `objects.hsas` collection whose ids are already HSA codes —
  // no county merge needed. HSA codes are state-FIPS-prefixed, so
  // single-state scoping filters by prefix; names still come from the
  // `hsaNames` table.
  const hsasObj = topo?.objects?.hsas;
  if (hsasObj) {
    const all = featuresOf(topo as unknown as Topology, hsasObj);
    const features: GeoJSON.Feature[] = [];
    for (const f of all) {
      const id = String(f.id).padStart(6, "0");
      if (scopeFips && id.slice(0, 2) !== scopeFips) continue;
      features.push({
        ...f,
        id,
        properties: { name: hsaNames[id] ?? id },
      });
    }
    return { type: "FeatureCollection" as const, features };
  }

  // HSAs are unions of counties: a states-only topology can't build them.
  const countyGeometries = topo?.objects?.counties?.geometries;
  if (!countyGeometries)
    return { type: "FeatureCollection" as const, features: [] };
  const groups = new Map<string, typeof countyGeometries>();

  for (const geom of countyGeometries) {
    const fips = String(geom.id).padStart(5, "0");
    // Single-state mode: drop counties outside the state before grouping, so
    // the resulting HSAs only cover the selected state.
    if (scopeFips && fips.slice(0, 2) !== scopeFips) continue;
    const hsaCode = fipsToHsa[fips];
    if (!hsaCode) continue;
    if (!groups.has(hsaCode)) groups.set(hsaCode, []);
    groups.get(hsaCode)!.push(geom);
  }

  const features: GeoJSON.Feature[] = [];
  for (const [hsaCode, geoms] of groups) {
    features.push({
      type: "Feature",
      id: hsaCode,
      properties: { name: hsaNames[hsaCode] ?? hsaCode },
      geometry: merge(topo as unknown as Topology, geoms as any),
    });
  }

  return { type: "FeatureCollection" as const, features };
});

// Every county in the topology, unscoped. Split out of `baseFeaturesGeo` so
// the mixed-level code can index counties without depending on the base
// geoType (and without re-running topojson's `feature()` per consumer).
const countiesFeatures = computed<ChoroplethFeature[]>(() => {
  const topo = usTopology.value as unknown as
    { objects?: { counties?: NamedGeometry } } | undefined;
  const obj = topo?.objects?.counties;
  if (!obj) return [];
  return featuresOf(topo as unknown as Topology, obj) as ChoroplethFeature[];
});

// ─── Generic feature set (`regions`) ─────────────────────────────────────
// The parts of `regions`, read through computeds that return the raw
// values, so a new `regions` object carrying the same topology or
// collection (an inline template literal, re-created on every parent
// render) does not decode, refit, and rebuild the map again.
const regionsTopology = computed<Topology | undefined>(() => {
  const topo = props.regions?.topology;
  return topo ? (toRaw(topo) as Topology) : undefined;
});
const regionsGeojson = computed(() => {
  const fc = props.regions?.geojson;
  return fc ? toRaw(fc) : undefined;
});
const regionsObjectName = computed(() => props.regions?.object);
const regionsIdProperty = computed(() => props.regions?.idProperty ?? "id");
const regionsNameProperty = computed(
  () => props.regions?.nameProperty ?? "name",
);
const regionsBordersObject = computed(() => props.regions?.borders?.object);
const regionsBordersGeojson = computed(() => {
  const fc = props.regions?.borders?.geojson;
  return fc ? toRaw(fc) : undefined;
});

/** A named object of the regions topology (default: its first), or null with a warning. */
function regionsObject(
  name: string | undefined,
  what: string,
): GeometryObject | null {
  const topo = regionsTopology.value;
  if (!topo) return null;
  const key = name ?? Object.keys(topo.objects)[0];
  const obj = key ? topo.objects[key] : undefined;
  if (!obj) {
    console.warn(
      `[ChoroplethMap] regions.${what}: topology has no object "${key}"; nothing drawn.`,
    );
    return null;
  }
  return obj as GeometryObject;
}

// The object the regions are drawn from (topology mode), shared by the
// feature set and the exterior outline.
const regionsDrawObject = computed(() =>
  regionsObject(regionsObjectName.value, "object"),
);

// d3-geo reads rings on the sphere: an exterior ring must wind clockwise
// (a counter-clockwise ring, the RFC 7946 convention most GeoJSON tools
// emit, is the rest of the globe) and a hole the other way. Rewind any
// ring that encloses more than a hemisphere on its own so caller data in
// either convention draws the small polygon. Geometry that needs no
// change is returned as is; only flipped rings are copied.
const HEMISPHERE = 2 * Math.PI;
function rewindRing(
  ring: GeoJSON.Position[],
  hole: boolean,
): GeoJSON.Position[] {
  const area = geoArea({ type: "Polygon", coordinates: [ring] });
  return area > HEMISPHERE !== hole ? ring.slice().reverse() : ring;
}
function rewindPolygon(rings: GeoJSON.Position[][]): GeoJSON.Position[][] {
  const out = rings.map((ring, i) => rewindRing(ring, i > 0));
  return out.some((ring, i) => ring !== rings[i]) ? out : rings;
}
function rewindGeometry(g: GeoJSON.Geometry | null): GeoJSON.Geometry | null {
  if (g?.type === "Polygon") {
    const coordinates = rewindPolygon(g.coordinates);
    return coordinates === g.coordinates ? g : { type: "Polygon", coordinates };
  }
  if (g?.type === "MultiPolygon") {
    const coordinates = g.coordinates.map(rewindPolygon);
    return coordinates.some((poly, i) => poly !== g.coordinates[i])
      ? { type: "MultiPolygon", coordinates }
      : g;
  }
  return g;
}

// Normalizes the caller's regions to the shape the US path produces: a
// string `id` (from `idProperty`, else the feature's own id) and
// `properties.name` (from `nameProperty`, else the id). The original
// properties are kept alongside for the `#tooltip` slot's `feature`.
const genericFeatures = computed<ChoroplethFeature[]>(() => {
  if (!isGeneric.value) return [];
  let raw: GeoJSON.Feature[];
  const geojson = regionsGeojson.value;
  const topo = regionsTopology.value;
  if (geojson) {
    raw = geojson.features;
  } else if (topo) {
    const obj = regionsDrawObject.value;
    if (!obj) return [];
    raw = featuresOf(topo, obj);
  } else {
    console.warn(
      "[ChoroplethMap] `regions` needs a `topology` or a `geojson` collection; nothing drawn.",
    );
    return [];
  }
  const idProp = regionsIdProperty.value;
  const nameProp = regionsNameProperty.value;
  const out: ChoroplethFeature[] = [];
  let skipped = 0;
  for (const f of raw) {
    const props_ = f.properties as Record<string, unknown> | null;
    const rawId = props_?.[idProp] ?? f.id;
    if (rawId == null) {
      skipped++;
      continue;
    }
    const id = String(rawId);
    const rawName = props_?.[nameProp];
    out.push({
      type: "Feature",
      id,
      geometry: rewindGeometry(f.geometry),
      properties: { ...props_, name: rawName == null ? id : String(rawName) },
    });
  }
  if (skipped) {
    console.warn(
      `[ChoroplethMap] regions: ${skipped} feature(s) have no "${idProp}" property or id and were skipped.`,
    );
  }
  return out;
});

// Every ring of every polygon in a collection, as one MultiLineString. The
// GeoJSON form of `regions.borders`: with no shared-arc topology there is
// no cheap way to keep only interior edges, so neighbors each draw their
// shared edge (indistinguishable on screen for an opaque stroke).
function collectionRings(
  fc: GeoJSON.FeatureCollection,
): GeoJSON.MultiLineString | null {
  const lines: GeoJSON.Position[][] = [];
  for (const f of fc.features) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === "Polygon") lines.push(...g.coordinates);
    else if (g.type === "MultiPolygon") {
      for (const poly of g.coordinates) lines.push(...poly);
    } else if (g.type === "LineString") lines.push(g.coordinates);
    else if (g.type === "MultiLineString") lines.push(...g.coordinates);
  }
  return lines.length ? { type: "MultiLineString", coordinates: lines } : null;
}

// `regions.borders`: the generic stand-in for the state-borders mesh
// (styled by `theme.borders`). TopoJSON meshes the shared edges of the named
// object; GeoJSON draws the collection's rings.
const genericBordersMesh = computed<GeoJSON.MultiLineString | null>(() => {
  const geojson = regionsBordersGeojson.value;
  if (geojson) return collectionRings(geojson);
  const name = regionsBordersObject.value;
  if (!name) return null;
  const obj = regionsObject(name, "borders.object");
  return obj ? mesh(regionsTopology.value!, obj, sharedEdges) : null;
});

// `theme.outline` in generic mode: the exterior of the drawn object, which
// only a topology can supply (arcs used by exactly one region). GeoJSON
// regions draw no exterior outline.
const genericOutlineMesh = computed<GeoJSON.MultiLineString | null>(() => {
  if (regionsGeojson.value) return null;
  const obj = regionsDrawObject.value;
  return obj ? mesh(regionsTopology.value!, obj, exteriorEdges) : null;
});

// Features at the base `geoType`, scoped by the `state` prop — the map before
// any per-state level overrides (`data[].geoType`) are mixed in.
const baseFeaturesGeo = computed<ChoroplethFeature[]>(() => {
  if (isGeneric.value) return genericFeatures.value;
  // hsaFeaturesGeo already honors `state` (it scopes the source counties).
  if (props.geoType === "hsas")
    return hsaFeaturesGeo.value.features as ChoroplethFeature[];
  const scopeFips = stateFips.value;
  if (props.geoType === "counties") {
    const fc = countiesFeatures.value;
    if (!scopeFips) return fc;
    return fc.filter(
      (f) => String(f.id).padStart(5, "0").slice(0, 2) === scopeFips,
    );
  }
  const fc = statesFeatures.value as ChoroplethFeature[];
  if (!scopeFips) return fc;
  return fc.filter((f) => String(f.id).padStart(2, "0") === scopeFips);
});

// ─── Mixed geographic levels (`data[].geoType`) ──────────────────────────
//
// A data row that declares a level other than the base `geoType` re-tiles its
// whole state at that level: a state row merges a county map's counties into
// one shape, a county row splits a state map's state into counties. See
// `mixedGeo.ts` for the substitution itself.

// HSA code → 2-digit state FIPS, inverted from the FIPS→HSA table. HSA
// codes aren't state-prefixed, so this is the only way to place one.
const hsaToState = computed<Map<string, string> | null>(() => {
  const mod = hsaTables.value;
  if (!mod) return null;
  const m = new Map<string, string>();
  for (const fips in mod.fipsToHsa)
    m.set(mod.fipsToHsa[fips], fips.slice(0, 2));
  return m;
});

const levelLookups = computed(() => {
  const build = (
    features: ChoroplethFeature[],
  ): LevelLookup<ChoroplethFeature> => {
    const byId = new Map<string, ChoroplethFeature>();
    const byName = new Map<string, string>();
    for (const f of features) {
      if (f.id == null) continue;
      const id = String(f.id);
      byId.set(id, f);
      if (f.properties?.name != null) byName.set(f.properties.name, id);
    }
    return { byId, byName };
  };
  // Getters, so indexing a level only happens if a row actually references it.
  return {
    states: () => build(statesFeatures.value as ChoroplethFeature[]),
    counties: () => build(countiesFeatures.value),
    hsas: () => build(hsaFeaturesGeo.value.features as ChoroplethFeature[]),
  };
});

function levelLookup(level: GeoType): LevelLookup<ChoroplethFeature> | null {
  const lookup = levelLookups.value[level]();
  return lookup.byId.size ? lookup : null;
}

const overrideResolution = computed<OverrideResolution>(() =>
  isGeneric.value
    ? { overrides: new Map(), unresolved: [], conflicts: [] }
    : resolveGeoOverrides(
        props.data,
        props.geoType,
        levelLookup,
        hsaToState.value,
      ),
);

// Serialized first so the override map's *identity* only changes when the set
// of overrides does. `featuresGeo` hangs off it, and rebuilding every path on
// each `data` update (the animation case) would be a real cost.
const geoOverrideKey = computed(() =>
  serializeOverrides(overrideResolution.value.overrides),
);
const geoOverrides = computed(() => parseOverrides(geoOverrideKey.value));

const mixedFeatures = computed(() =>
  mixFeatures(
    baseFeaturesGeo.value,
    props.geoType,
    geoOverrides.value,
    levelLookup,
    hsaToState.value,
    stateFips.value,
  ),
);

/** Feature id → level, for features substituted by a `data[].geoType` row. */
const featureLevelById = computed(() => mixedFeatures.value.levelById);

/** The level a rendered feature is drawn at. */
function levelOf(featureId: string): GeoType {
  return featureLevelById.value.get(featureId) ?? props.geoType;
}

// ─── DC enlargement (enlargeDc) ──────────────────────────────────────────
const DC_DEFAULT_SCALE = 4;

// Base enlargement factor, or null when off. Disabled in single-state mode
// (a map scoped to a state is already zoomed in).
const dcScaleBase = computed<number | null>(() => {
  // Unset means "on for state-level maps, off elsewhere"; an explicit
  // `false` always disables.
  if (isGeneric.value) return null;
  const v = props.enlargeDc ?? props.geoType === "states";
  if (!v || stateFips.value) return null;
  const s = v === true ? DC_DEFAULT_SCALE : Number(v);
  return Number.isFinite(s) && s > 1 ? s : null;
});

// DC's feature id at the rendered level. Null when the enlargement is off,
// or until the HSA mapping arrives on HSA maps.
const dcFeatureId = computed<string | null>(() => {
  if (dcScaleBase.value == null) return null;
  if (props.geoType === "states") return "11";
  if (props.geoType === "counties") return "11001";
  return hsaTables.value?.fipsToHsa["11001"] ?? null;
});

// Zoom-aware effective scale: hold DC at a constant enlarged on-screen size
// (base ÷ k) until its true geography catches up at k ≥ base, then render
// it undistorted. `scaleK` updates per zoom frame, so the size animates
// smoothly through gestures and transitions with no threshold pop.
const dcEffScale = computed(() => {
  const s = dcScaleBase.value;
  if (s == null || dcFeatureId.value == null) return 1;
  return Math.max(1, s / scaleK.value);
});

const featuresGeo = computed(() => {
  let features = mixedFeatures.value.features;
  // The enlarged DC overlaps its neighbors, so it must paint (and pick)
  // last — in both backends, draw order follows this array.
  const dcId = dcFeatureId.value;
  if (dcId != null) {
    const i = features.findIndex((f) => String(f.id) === dcId);
    if (i >= 0 && i !== features.length - 1) {
      features = [
        ...features.slice(0, i),
        ...features.slice(i + 1),
        features[i],
      ];
    }
  }
  return { type: "FeatureCollection" as const, features };
});

watch(
  () => overrideResolution.value,
  ({ unresolved, conflicts }) => {
    if (unresolved.length) {
      console.warn(
        `[ChoroplethMap] data rows with a geoType that resolved to no state: ${unresolved.join(", ")}. ` +
          `Use a FIPS/HSA code or feature name available in that geoType.`,
      );
    }
    if (conflicts.length) {
      console.warn(
        `[ChoroplethMap] data rows claiming an already-mixed state at a different geoType: ${conflicts.join(", ")}. ` +
          `A state renders at one level; the first row wins.`,
      );
    }
  },
  { immediate: true },
);

const stateBordersPath = computed(() => {
  if (isGeneric.value) return genericBordersMesh.value;
  if (props.geoType !== "counties" && props.geoType !== "hsas") return null;
  // Single-state mode: trace just the selected state's outline instead of
  // the full national state-border mesh.
  if (stateFips.value) return stateOutlineFeature.value;
  const topo = usTopology.value as unknown as CountiesTopo | undefined;
  const states = topo?.objects?.states;
  return states ? mesh(topo!, states, sharedEdges) : null;
});

// Exterior boundary of the rendered geography (theme.outline): the nation
// outline on national maps, the selected state's boundary in single-state
// mode. Meshed from arcs used by exactly one feature (a === b), over the
// counties object for county/HSA maps (an HSA union shares the counties'
// exterior). Lazy: the arc pass only runs once a visible outline color
// resolves, so maps without an outline never pay for it.
const outlineMesh = computed<GeoJSON.MultiLineString | null>(() => {
  if (!resolvedTheme.value.outline) return null;
  if (isGeneric.value) return genericOutlineMesh.value;
  const topo = usTopology.value as unknown as
    | {
        objects?: {
          states?: NamedGeometry;
          counties?: NamedGeometry;
          hsas?: GeometryCollection;
        };
      }
    | undefined;
  const useCounties = props.geoType === "counties" || props.geoType === "hsas";
  // A pre-merged HSA topology has no counties object; its `objects.states`
  // meshes to the same exterior (both objects partition the same territory
  // over a shared arc set, so arcs used exactly once are the same coastline).
  // Gated on `hsas` so topologies that simply lack counties still get none.
  const obj = useCounties
    ? (topo?.objects?.counties ??
      (topo?.objects?.hsas ? topo?.objects?.states : undefined))
    : topo?.objects?.states;
  if (!obj) return null;
  const scope = stateFips.value;
  if (!scope) {
    return mesh(topo as unknown as Topology, obj, exteriorEdges);
  }
  const pad = obj === topo?.objects?.counties ? 5 : 2;
  const geometries = obj.geometries.filter(
    (g) => String(g.id).padStart(pad, "0").slice(0, 2) === scope,
  );
  return mesh(
    topo as unknown as Topology,
    { type: "GeometryCollection", geometries } as NamedGeometry,
    exteriorEdges,
  );
});

// Decor meshes (theme.countyBorders / theme.hsaBorders): the filtering
// lives in bordersMesh.ts; these computeds only gather the reactive inputs.
const meshOptions = () => ({
  scope: stateFips.value,
  overridden: geoOverrides.value,
});

// County-boundary mesh over HSA and state-level maps. Lazy: runs once a
// visible color resolves (HSA maps also wait for the FIPS→HSA table).
// Skipped on county maps.
const countyBordersMesh = computed<GeoJSON.MultiLineString | null>(() => {
  if (!resolvedTheme.value.countyBorders) return null;
  if (props.geoType !== "hsas" && props.geoType !== "states") return null;
  let groupOf: (id: unknown) => string | undefined;
  if (props.geoType === "hsas") {
    const table = hsaTables.value?.fipsToHsa;
    if (!table) return null;
    groupOf = (id) => table[pad5(id)];
  } else {
    groupOf = (id) => pad5(id).slice(0, 2);
  }
  return meshCounties(
    usTopology.value,
    countyBordersPredicate(groupOf),
    meshOptions(),
  );
});

// HSA-boundary mesh over county and state-level maps, giving a
// county-interactive map (dataGeoType: "hsas") crisp HSA separators.
// Skipped on HSA maps.
const hsaBordersMesh = computed<GeoJSON.MultiLineString | null>(() => {
  if (!resolvedTheme.value.hsaBorders) return null;
  if (props.geoType !== "counties" && props.geoType !== "states") return null;
  const table = hsaTables.value?.fipsToHsa;
  if (!table) return null;
  return meshCounties(
    usTopology.value,
    hsaBordersPredicate(table),
    meshOptions(),
  );
});

// County-borders LOD (countyBordersMinZoom): with zoom enabled the mesh
// only shows at/past the threshold; a static map can't zoom, so it always
// shows. `scaleK` updates per zoom frame, but this only flips at the
// threshold crossing.
const countyBordersZoomVisible = computed(
  () => !props.zoom || scaleK.value >= props.countyBordersMinZoom,
);

// Breathing room (canonical px) around a single state so its outline isn't
// flush against the SVG edge. Only applied in single-state mode.
const STATE_FIT_INSET = 12;

// Right margin (canonical px) reserved by `stateLabels` on national maps:
// without it the projection fits the landmass flush to the viewport edge
// and the east-coast callout column has nowhere to sit near its states —
// labels sank below Maine instead of stacking beside New England. Sized to
// hold one label plus its gap at typical rendered widths.
const STATE_LABELS_FIT_PAD = 48;

// Resolved `tightFit` amount in [0,1]: false/0 → 0 (full fit), true → 1.
const tightFitAmount = computed(() => {
  const v = props.tightFit;
  if (v === true) return 1;
  if (!v) return 0;
  return Math.max(0, Math.min(1, Number(v)));
});

// Predicate marking a feature id as off the contiguous US (Alaska, Hawaii,
// and the territories that albersUsaTerritories draws as insets), so the
// projection can re-fit to just the contiguous US. States/counties key off
// the FIPS prefix directly; HSA ids are HSA codes, so an HSA has to be placed
// through the `fipsToHsa` table (null until the mapping arrives, so the crop
// kicks in once it's ready). Each id is read at the level it renders at, which
// mixed-level maps make per-feature.
const OFF_CONUS_STATES = new Set(["02", "15", "60", "66", "69", "72", "78"]);
const isOffConusFeature = computed<((id: string) => boolean) | null>(() => {
  const hsaStates = hsaToState.value;
  const usesHsas =
    props.geoType === "hsas" ||
    [...featureLevelById.value.values()].includes("hsas");
  if (usesHsas && !hsaStates) return null;
  return (id) => {
    const st = stateOfId(levelOf(id), id, hsaStates);
    return st != null && OFF_CONUS_STATES.has(st);
  };
});

// The national fit target with Alaska, Hawaii and the territories removed, so the projection
// can be re-fit to just the contiguous US. Null when the crop is off, in
// single-state mode, before the off-CONUS predicate is ready, or when nothing was
// removed — the projection then uses the plain full fit.
const conusFeaturesGeo = computed(() => {
  if (tightFitAmount.value <= 0 || stateFips.value) return null;
  const isOffConus = isOffConusFeature.value;
  if (!isOffConus) return null;
  const fc = featuresGeo.value;
  const kept = fc.features.filter((f) => !isOffConus(String(f.id)));
  if (kept.length === fc.features.length) return null;
  return { type: "FeatureCollection" as const, features: kept };
});

const NAMED_PROJECTIONS: Record<MapProjectionName, () => GeoProjection> = {
  albersUsa: geoAlbersUsa,
  albersUsaTerritories: geoAlbersUsaTerritories,
  mercator: geoMercator,
  equirectangular: geoEquirectangular,
  equalEarth: geoEqualEarth,
};

// Unfitted projection from the `projection` prop. Generic maps default to
// Mercator (Albers USA projects anything outside the US to nothing); US
// maps keep Albers USA.
function newProjection(): GeoProjection {
  const p = props.projection;
  if (typeof p === "function") return p(width.value, height.value);
  const name = p ?? (isGeneric.value ? "mercator" : "albersUsa");
  return (NAMED_PROJECTIONS[name] ?? geoAlbersUsa)();
}

type Extent = [[number, number], [number, number]];

// Fit the projection to `object`. A projection that cannot place it (Albers
// USA covers the 50 states + DC; the island territories, or any custom
// region, fall outside) yields a NaN transform and every path renders as
// "MNaN,NaN…", so fall back to a plain Mercator. Silent for the implicit
// US default; an explicit `projection` that fails warns once.
let warnedProjectionFallback = false;
function fitProjection(
  extent: Extent,
  object: GeoPermissibleObjects,
): GeoProjection {
  const fitted = newProjection().fitExtent(extent, object);
  if ("features" in object && object.features.length === 0) return fitted;
  const c = geoPath(fitted).centroid(object);
  if (Number.isFinite(c[0]) && Number.isFinite(c[1])) return fitted;
  if (props.projection != null && !warnedProjectionFallback) {
    warnedProjectionFallback = true;
    console.warn(
      "[ChoroplethMap] the `projection` cannot place these regions; falling back to Mercator.",
    );
  }
  return geoMercator().fitExtent(extent, object);
}

const mapProjection = computed(() => {
  if (isGeneric.value) {
    return fitProjection(
      [
        [0, 0],
        [width.value, height.value],
      ],
      featuresGeo.value,
    );
  }
  const outline = stateOutlineFeature.value;
  if (stateFips.value && outline) {
    return fitProjection(
      [
        [STATE_FIT_INSET, STATE_FIT_INSET],
        [width.value - STATE_FIT_INSET, height.value - STATE_FIT_INSET],
      ],
      outline,
    );
  }
  // stateLabels reserves a slim right margin so the callout column can hug
  // the east coast; both the full and tight fits use the same extent, so
  // the tight-fit lerp composes with it unchanged.
  const extent: Extent = [
    [0, 0],
    [
      width.value - (usStateLabels.value ? STATE_LABELS_FIT_PAD : 0),
      height.value,
    ],
  ];
  const full = fitProjection(extent, featuresGeo.value);
  const conus = conusFeaturesGeo.value;
  if (!conus) return full;
  // Tighten the fit by interpolating the projection's scale + translate from
  // the full fit toward the contiguous-US fit. At amount 1 CONUS fills the
  // frame and Alaska's western tail (and Hawaii) clip into the lower-left
  // corner, cropped by the SVG/canvas viewport. Everything downstream (paths,
  // picking, tooltip anchors, focus zoom) derives from this projection, so
  // both renderers stay consistent.
  const tight = fitProjection(extent, conus);
  const t = tightFitAmount.value;
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const fullScale = full.scale();
  const [fx, fy] = full.translate();
  const [tx, ty] = tight.translate();
  return full
    .scale(lerp(fullScale, tight.scale()))
    .translate([lerp(fx, tx), lerp(fy, ty)]);
});

const pathGenerator = computed(() => geoPath(mapProjection.value));

// Default feature stroke width is halved on dense maps (counties/hsas);
// an explicit theme.strokeWidth applies as-is on every geoType.
const effectiveStrokeWidth = computed(() => {
  const w = resolvedTheme.value.strokeWidth;
  if (w != null) return w;
  if (isGeneric.value) return 0.5;
  return props.geoType === "counties" || props.geoType === "hsas" ? 0.25 : 0.5;
});

const effectiveBordersWidth = computed(
  () => resolvedTheme.value.bordersWidth ?? 1,
);
// County lines default to the feature stroke width: they subdivide the
// features, so they should never read heavier than the features' own
// separators — the color carries the distinction.
const effectiveCountyBordersWidth = computed(
  () => resolvedTheme.value.countyBordersWidth ?? effectiveStrokeWidth.value,
);
const effectiveHsaBordersWidth = computed(
  () => resolvedTheme.value.hsaBordersWidth ?? effectiveStrokeWidth.value,
);
const effectiveOutlineWidth = computed(
  () => resolvedTheme.value.outlineWidth ?? 1,
);

// Per-geoType name → id index, mirroring featuresByGeoType. Drives the
// "pass a feature name instead of an id" fallback for both `data` (with
// dataGeoType applied) and `focus` (where each FocusItem can specify its
// own geoType). O(features) per geoType, computed once per topology change.
const nameToIdByGeoType = computed(() => {
  const map = new Map<GeoType, Map<string, string>>();
  for (const [gt, lookup] of featuresByGeoType.value) {
    const m = new Map<string, string>();
    for (const [id, f] of lookup) {
      if (f.properties?.name != null) m.set(f.properties.name, id);
    }
    map.set(gt, m);
  }
  return map;
});

// Maps a base feature id to the id it should look up in `dataMap` under
// the active `dataGeoType`. Supports county→hsa (via fipsToHsa), county→
// state (FIPS prefix), and hsa→state (HSA-code prefix). Returns the id
// unchanged when dataGeoType is unset or equal to the base geoType.
function baseToDataId(baseId: string): string | undefined {
  const dataGt = props.dataGeoType;
  if (isGeneric.value || !dataGt || dataGt === props.geoType) return baseId;
  if (props.geoType === "counties" && dataGt === "hsas") {
    return hsaTables.value?.fipsToHsa[baseId];
  }
  if (props.geoType === "counties" && dataGt === "states") {
    return baseId.slice(0, 2);
  }
  if (props.geoType === "hsas" && dataGt === "states") {
    return baseId.slice(0, 2);
  }
  // Other combinations (e.g. coloring HSAs by per-county data) require
  // aggregation rules we haven't specified — silently treat as no data.
  return undefined;
}

// id → feature lookup used by `applyFocus`. Cached so focus changes don't
// trigger a linear scan through 3k+ features per apply.
const featuresById = computed(() => {
  const m = new Map<string, ChoroplethFeature>();
  for (const f of featuresGeo.value.features) {
    if (f.id != null) m.set(String(f.id), f as ChoroplethFeature);
  }
  return m;
});

// Normalized array form of `props.focus`. Bare strings collapse into
// `{ id }` so downstream code only has to deal with FocusItem objects.
const normalizedFocus = computed<FocusItem[]>(() => {
  const f = props.focus;
  if (f == null) return [];
  const arr = Array.isArray(f) ? f : [f];
  return arr.map((x) => (typeof x === "string" ? { id: x } : x));
});

// Per-geoType feature lookups. Populated for any geoType the topology
// supports (states-only topology → just "states"; counties topology →
// all three, with HSAs derived via the FIPS→HSA mapping). Used by
// resolveFocusItems so a single focus call can mix geoTypes.
const featuresByGeoType = computed(() => {
  const map = new Map<GeoType, Map<string, ChoroplethFeature>>();
  // The base geoType is always represented by what's actually rendered (which
  // on a mixed-level map includes the substituted features).
  map.set(props.geoType, featuresById.value);
  for (const gt of ["states", "counties", "hsas"] as GeoType[]) {
    if (map.has(gt)) continue;
    const lookup = levelLookup(gt);
    if (lookup) map.set(gt, lookup.byId);
  }
  return map;
});

const dataMap = computed(() => {
  const map = new Map<string, number | string>();
  if (!props.data) return map;
  // Name fallback resolves in whichever geoType the data is keyed by — the
  // row's own `geoType` when it declares one (mixed-level maps), else the
  // map-wide `dataGeoType`.
  for (const d of props.data) {
    map.set(d.id, d.value);
    const fid = nameToIdByGeoType.value
      .get(levelOfItem(d.geoType ?? props.dataGeoType))
      ?.get(d.id);
    if (fid) map.set(fid, d.value);
  }
  return map;
});

// Rows that set `hatch`, keyed like `dataMap`.
const hatchByDataId = computed(() => {
  const map = new Map<string, boolean>();
  for (const d of props.data ?? []) {
    if (d.hatch === undefined) continue;
    map.set(d.id, d.hatch);
    const fid = nameToIdByGeoType.value
      .get(levelOfItem(d.geoType ?? props.dataGeoType))
      ?.get(d.id);
    if (fid) map.set(fid, d.hatch);
  }
  return map;
});

const hatchLayout = computed(() => ({
  spacing: props.hatchStyle?.spacing ?? HATCH_DEFAULTS.spacing,
  width: props.hatchStyle?.width ?? HATCH_DEFAULTS.width,
  angle: props.hatchStyle?.angle ?? HATCH_DEFAULTS.angle,
}));

// A valid `colorScale.domain`, or null to derive the extent from the data.
// An unusable domain (non-finite, reversed, or empty) warns and is ignored.
const fixedDomain = computed<[number, number] | null>(() => {
  const scale = props.colorScale;
  const domain = Array.isArray(scale) ? undefined : scale?.domain;
  if (!domain) return null;
  const [min, max] = domain;
  return Number.isFinite(min) && Number.isFinite(max) && min < max
    ? [min, max]
    : null;
});
watch(
  () =>
    Array.isArray(props.colorScale) ? undefined : props.colorScale?.domain,
  (domain) => {
    if (domain && !fixedDomain.value) {
      console.warn(
        `[ChoroplethMap] colorScale.domain [${domain.join(", ")}] must be two finite numbers with min < max; using the data extent.`,
      );
    }
  },
  { immediate: true },
);

const extent = computed(() => {
  const fixed = fixedDomain.value;
  if (fixed) return { min: fixed[0], max: fixed[1] };
  if (!props.data || props.data.length === 0) return { min: 0, max: 1 };
  let min = Infinity;
  let max = -Infinity;
  for (const d of props.data) {
    if (typeof d.value === "number") {
      if (d.value < min) min = d.value;
      if (d.value > max) max = d.value;
    }
  }
  if (!isFinite(min)) return { min: 0, max: 1 };
  if (min === max) return { min, max: min + 1 };
  return { min, max };
});

const isCategorical = computed(
  () =>
    Array.isArray(props.colorScale) &&
    props.colorScale.length > 0 &&
    "value" in props.colorScale[0],
);

const isThreshold = computed(
  () => Array.isArray(props.colorScale) && !isCategorical.value,
);

const DEFAULT_MIN_COLOR = "#e5f0fa";
const DEFAULT_MAX_COLOR = "#08519c";

const minColor = computed(() =>
  !isThreshold.value
    ? ((props.colorScale as ChoroplethColorScale | undefined)?.min ??
      DEFAULT_MIN_COLOR)
    : "",
);
const maxColor = computed(() =>
  !isThreshold.value
    ? ((props.colorScale as ChoroplethColorScale | undefined)?.max ??
      DEFAULT_MAX_COLOR)
    : "",
);

// Sorted high-to-low so the first match wins (highest threshold ≤ value).
// Cached so we don't re-sort 3k+ times during a rebuild.
const thresholdStopsDesc = computed(() =>
  isThreshold.value
    ? (props.colorScale as ThresholdStop[])
        .slice()
        .sort((a, b) => b.min - a.min)
    : null,
);

type ResolvedStopStyle = {
  color: string;
  stroke?: string;
  highlight?: string;
  hatch?: boolean;
};

// Every scale color and optional stop style is routed through the theme
// probe, so var() / light-dark() paints on both backends and re-resolves on
// page theme flips. Stop entries are flattened as color/stroke/highlight,
// and the hatch line color rides along as the last entry.
const scalePaintInputs = computed<string[]>(() => {
  const hatchColor = props.hatchStyle?.color || "transparent";
  if (isCategorical.value) {
    return [
      ...(props.colorScale as CategoricalStop[]).flatMap((s) => [
        s.color,
        s.stroke ?? "transparent",
        s.highlight ?? "transparent",
      ]),
      hatchColor,
    ];
  }
  const thresholds = thresholdStopsDesc.value;
  if (thresholds) {
    return [
      ...thresholds.flatMap((s) => [
        s.color,
        s.stroke ?? "transparent",
        s.highlight ?? "transparent",
      ]),
      hatchColor,
    ];
  }
  return [minColor.value, maxColor.value, hatchColor];
});

const resolvedScalePaints = computed(() => {
  const colors = scalePaintInputs.value;
  return mapTheme.resolvePalette(colors, colors);
});

function resolvedStopStyle(
  stop: ThresholdStop | CategoricalStop,
  index: number,
): ResolvedStopStyle {
  const resolved = resolvedScalePaints.value;
  const offset = index * 3;
  return {
    color: resolved[offset] ?? stop.color,
    stroke: stop.stroke ? (resolved[offset + 1] ?? stop.stroke) : undefined,
    highlight: stop.highlight
      ? (resolved[offset + 2] ?? stop.highlight)
      : undefined,
    hatch: stop.hatch,
  };
}

// Which stops are hatched, as a value: a flag flipped in place repaints.
const stopHatchKey = computed(() =>
  Array.isArray(props.colorScale)
    ? props.colorScale.map((stop) => (stop.hatch ? "1" : "0")).join("")
    : "",
);

const hatchInUse = computed(
  () => hatchByDataId.value.size > 0 || stopHatchKey.value.includes("1"),
);

/** Hatch line color over `fill`: `hatchStyle.color`, or one that shows. */
function hatchColorOver(fill: string): string {
  const custom = props.hatchStyle?.color;
  if (custom) return resolvedScalePaints.value.at(-1) ?? custom;
  const rgb = resolveColorToRgb(fill);
  return rgb && relativeLuminance(rgb) > HATCH_LUMINANCE_SPLIT
    ? HATCH_ON_LIGHT
    : HATCH_ON_DARK;
}

// Unresolvable endpoint colors fall back to the default scale endpoints.
function interpolateColor(t: number): string {
  const resolved = resolvedScalePaints.value;
  const [r1, g1, b1] = parseRgb(resolved[0] ?? "") ?? [229, 240, 250];
  const [r2, g2, b2] = parseRgb(resolved[1] ?? "") ?? [8, 81, 156];
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${b})`;
}

const categoricalByValue = computed(() => {
  if (!isCategorical.value) return null;
  const m = new Map<string, ResolvedStopStyle>();
  (props.colorScale as CategoricalStop[]).forEach((s, i) => {
    m.set(s.value, resolvedStopStyle(s, i));
  });
  return m;
});

/**
 * Looks up the data value for a rendered feature id, honoring `dataGeoType`.
 * Features substituted by a mixed-level row carry their own level, so they're
 * keyed by their own id and skip the `dataGeoType` remapping entirely.
 */
function valueFor(featureId: string): number | string | undefined {
  const dataId = dataIdFor(featureId);
  return dataId == null ? undefined : dataMap.value.get(dataId);
}

function dataIdFor(featureId: string): string | undefined {
  return featureLevelById.value.has(featureId)
    ? featureId
    : baseToDataId(featureId);
}

/** The `hatch` flag of a feature's data row, if the row sets one. */
function rowHatchFor(featureId: string): boolean | undefined {
  if (hatchByDataId.value.size === 0) return undefined;
  const dataId = dataIdFor(featureId);
  return dataId == null ? undefined : hatchByDataId.value.get(dataId);
}

// Features the projection places nowhere (Albers USA drops the island
// territories), or null when it places none, which fitProjection's Mercator
// fallback handles. Null-ness doesn't depend on the fit, so an unfitted
// projection keeps this off the resize path, and data changes only re-check
// this list.
const unplacedFeatureIds = computed<string[] | null>(() => {
  const path = geoPath(newProjection());
  const unplaced: string[] = [];
  let placed = false;
  for (const f of featuresGeo.value.features) {
    if (Number.isFinite(path.bounds(f)[0][0])) placed = true;
    else unplaced.push(String(f.id));
  }
  return placed ? unplaced : null;
});

// Regions with data that draw as nothing; warns again only when that set
// changes.
let lastUnplacedWarning = "";
watch(
  () =>
    (unplacedFeatureIds.value ?? []).filter((id) => valueFor(id) !== undefined),
  (unplaced) => {
    const key = unplaced.join(",");
    if (key === lastUnplacedWarning) return;
    lastUnplacedWarning = key;
    if (!unplaced.length) return;
    const shown = unplaced.slice(0, 5).join(", ");
    const more = unplaced.length > 5 ? ", …" : "";
    const hint = isGeneric.value
      ? ""
      : ' Use `projection="albersUsaTerritories"` to draw the US territories.';
    console.warn(
      `[ChoroplethMap] the projection cannot place ${unplaced.length} region${unplaced.length === 1 ? "" : "s"} with data (${shown}${more}).${hint}`,
    );
  },
  { immediate: true },
);

function stopStyleFor(id: string): ResolvedStopStyle | undefined {
  const value = valueFor(id);
  if (value == null) return undefined;
  const cat = categoricalByValue.value;
  if (cat) return cat.get(String(value));
  const thresholds = thresholdStopsDesc.value;
  if (thresholds) {
    const n = value as number;
    for (let i = 0; i < thresholds.length; i++) {
      if (n >= thresholds[i].min) {
        return resolvedStopStyle(thresholds[i], i);
      }
    }
  }
  return undefined;
}

/** Single color-resolution path. Missing rows get the theme's base fill. */
function colorFor(id: string): string {
  const value = valueFor(id);
  const noData = resolvedTheme.value.fill;
  if (value == null) return noData;
  if (isCategorical.value || isThreshold.value) {
    return stopStyleFor(id)?.color ?? noData;
  }
  const { min, max } = extent.value;
  // Clamp so values outside a fixed domain take the end colors.
  const t = ((value as number) - min) / (max - min);
  return interpolateColor(Math.max(0, Math.min(1, t)));
}

/** Hatch line color for a feature filled with `fill`, or undefined when
 * neither its row nor its scale stop is hatched. */
function hatchColorFor(id: string, fill: string): string | undefined {
  if (!hatchInUse.value) return undefined;
  const hatched = rowHatchFor(id) ?? stopStyleFor(id)?.hatch ?? false;
  return hatched ? hatchColorOver(fill) : undefined;
}

const sceneHatchFor = (id: string) => hatchColorFor(id, colorFor(id));

/** Per-stop feature stroke, or undefined for the theme default. */
function alternateStrokeFor(id: string): string | undefined {
  return stopStyleFor(id)?.stroke;
}

function strokeFor(id: string): string {
  return alternateStrokeFor(id) ?? resolvedTheme.value.stroke;
}

function highlightFor(id: string): string | undefined {
  return stopStyleFor(id)?.highlight;
}

const featureName = (
  feat: (typeof featuresGeo.value.features)[number],
): string => feat.properties?.name ?? String(feat.id);

function formatTooltipValue(value: number | string | undefined): string {
  if (value == null) return "";
  if (typeof value === "number" && props.tooltipValueFormat !== undefined) {
    return formatNumber(value, props.tooltipValueFormat);
  }
  return String(value);
}

/** Each feature's accessible name (aria-label, plus the SVG <title> when
 * no interactive tooltip is set): `featureLabel`'s, or "Name" /
 * "Name: formatted-value". */
function titleText(
  id: string,
  name: string,
  value: number | string | undefined,
): string {
  const hatch = rowHatchFor(id) === true;
  if (props.featureLabel) {
    return props.featureLabel({ id, name, value, hatch });
  }
  const label = value == null ? name : `${name}: ${formatTooltipValue(value)}`;
  return hatch && props.hatchLabel ? `${label}, ${props.hatchLabel}` : label;
}

// ─── Tooltip (fully synchronous; positioning uses cached size) ───────────
//
// The flow is:
//   1. mouseover  → setData (Vue patches slot props on the *child*) → position
//      using lastTooltipSize (possibly stale by one frame) → visibility:visible
//   2. tooltipObserver fires when the slot DOM has actually committed → we
//      refresh lastTooltipSize and re-apply the position if still visible.
//   3. mousemove  → rAF-throttled; re-runs the same flip/clamp placement as
//      the initial hover (direct DOM write of transform, no reactivity).
//   4. mouseout (leaving the map) → visibility:hidden.
//
// There is no `await` and no token: out-of-order completion is impossible
// because every step is synchronous from the event handler's perspective.

function attachTooltipObserver() {
  const el = tooltipChildRef.value?.getEl();
  if (!el) return;
  tooltipObserver?.disconnect();
  tooltipObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    // Cache the border-box size: `.chart-tooltip-content` carries padding
    // and a border, so contentRect under-measures by ~23px — enough to put
    // a left-flipped tooltip on top of the cursor instead of GAP away.
    const box = entry.borderBoxSize?.[0];
    lastTooltipSize.width = box ? box.inlineSize : entry.contentRect.width;
    lastTooltipSize.height = box ? box.blockSize : entry.contentRect.height;
    // Re-apply with the just-measured size. The hover positioned the
    // tooltip with the previous feature's size; when the new content is
    // wider, a left-flipped tooltip sits under the cursor (and can poke
    // past the clamp boundary) until corrected here.
    if (tooltipVisible && lastPointer) {
      applyTooltipPosition(lastPointer.x, lastPointer.y);
    }
  });
  tooltipObserver.observe(el);
}

function applyTooltipPosition(clientX: number, clientY: number) {
  const el = tooltipChildRef.value?.getEl();
  if (!el) return;
  // Use the cached size — accurate after the first ResizeObserver tick. On
  // the very first show before the observer has fired, this falls through
  // placeTooltip's no-flip path (size 0 → no flip), which simply pins the
  // tooltip to the right of the cursor.
  const chartRect = containerRef.value?.getBoundingClientRect();
  const { left, top } = placeTooltip(
    clientX,
    clientY,
    lastTooltipSize.width,
    lastTooltipSize.height,
    props.tooltipClamp,
    chartRect,
  );
  el.style.transform = `translate3d(${left}px, ${top}px, 0) translateY(-50%)`;
  // Safari reports client coordinates (events AND element rects) in
  // visual-viewport space, while position: fixed resolves against the
  // layout viewport — under page pinch-zoom the tooltip lands offset from
  // its target (typically "too high" by the pan offset). Rather than
  // sniffing engines, self-calibrate: re-measure where the tooltip
  // actually landed — the rect comes back in the same client space as the
  // target coords — and shift by the residual. Chrome measures ~0.
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  if (!vv || (vv.scale <= 1.01 && vv.offsetTop < 1 && vv.offsetLeft < 1)) {
    return;
  }
  const actual = el.getBoundingClientRect();
  const dx = actual.left - left;
  const dy = actual.top + actual.height / 2 - top;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
    el.style.transform = `translate3d(${left - dx}px, ${top - dy}px, 0) translateY(-50%)`;
  }
}

// The expanded touch view swaps the pointer-anchored tooltip for a bottom
// sheet: floating fixed positioning is unreliable there (Safari reports
// touch/rect coordinates in visual-viewport space once the page is
// pinch-zoomed), while a sheet pinned to the wrapper is always right.
const tooltipMode = computed<"float" | "sheet">(() =>
  fullscreen.isFullscreen.value && isTouchDevice() ? "sheet" : "float",
);

// Escape dismisses the tooltip (WCAG 1.4.13) without moving the pointer or
// focus; the next hover or focus shows it again. Captured, and recorded so
// that press leaves an expanded map expanded (`skipEscape`).
const tooltipEscapes = new WeakSet<Event>();
let listeningForEscape = false;

function onTooltipEscape(event: KeyboardEvent) {
  if (event.key !== "Escape" || !tooltipVisible) return;
  const target = event.target;
  if (
    target instanceof Element &&
    target.closest('[role="menu"], [role="dialog"]')
  ) {
    return;
  }
  tooltipEscapes.add(event);
  hideTooltip();
}

function listenForTooltipEscape(on: boolean) {
  if (typeof document === "undefined" || on === listeningForEscape) return;
  if (on) document.addEventListener("keydown", onTooltipEscape, true);
  else document.removeEventListener("keydown", onTooltipEscape, true);
  listeningForEscape = on;
}

function showTooltip(featId: string, clientX: number, clientY: number) {
  const data = tooltipDataById.get(featId);
  if (data) showTooltipData(data, clientX, clientY);
}

function showTooltipData(
  data: ChoroplethTooltipData,
  clientX: number,
  clientY: number,
) {
  const child = tooltipChildRef.value;
  if (!child) return;
  child.setData(data);
  tooltipVisible = true;
  listenForTooltipEscape(true);
  if (tooltipMode.value === "sheet") {
    child.setOpen(true);
    return;
  }
  const el = child.getEl();
  if (!el) return;
  lastPointer = { x: clientX, y: clientY };
  applyTooltipPosition(clientX, clientY);
  el.style.visibility = "visible";
}

function moveTooltip(clientX: number, clientY: number) {
  if (!tooltipVisible || tooltipMode.value === "sheet") return;
  pendingMoveX = clientX;
  pendingMoveY = clientY;
  if (pendingMoveFrame) return;
  pendingMoveFrame = requestAnimationFrame(() => {
    pendingMoveFrame = 0;
    if (!tooltipVisible) return;
    lastPointer = { x: pendingMoveX, y: pendingMoveY };
    // Re-run the same flip/clamp as the initial hover. This is already
    // rAF-coalesced (at most once per frame), so the flip/clamp cost is
    // negligible. Hardcoding the right side here instead made the tooltip
    // ignore the boundary while moving and fight showTooltip's per-feature
    // flip on dense maps (the tooltip appeared to switch sides).
    applyTooltipPosition(pendingMoveX, pendingMoveY);
  });
}

function hideTooltip() {
  if (!tooltipVisible) return;
  tooltipVisible = false;
  listenForTooltipEscape(false);
  lastPointer = null;
  tooltipChildRef.value?.setOpen(false);
  const el = tooltipChildRef.value?.getEl();
  if (el) el.style.visibility = "hidden";
}

/**
 * Sets `stroke-dasharray` (and `stroke-linecap` for round dots) on a
 * path element to match the requested FocusStyle. Used both for
 * highlighted base paths and for cross-geoType overlay paths.
 */
function applyDasharray(el: SVGPathElement, style?: FocusStyle) {
  if (style === "dashed") {
    // Long dash + short gap so the pattern reads clearly even when the
    // overlay is painted on top of a similarly-colored parent-border
    // mesh.
    el.setAttribute("stroke-dasharray", "8 4");
    el.removeAttribute("stroke-linecap");
  } else if (style === "dotted") {
    // 0-length dashes with round caps render as evenly-spaced dots.
    el.setAttribute("stroke-dasharray", "0 5");
    el.setAttribute("stroke-linecap", "round");
  } else {
    el.removeAttribute("stroke-dasharray");
    el.removeAttribute("stroke-linecap");
  }
}

// ─── Stroke-width compensation (no `vector-effect`) ──────────────────────
//
// WebKit renders `vector-effect: non-scaling-stroke` across thousands of
// paths dramatically slowly (the docs page dropped to ~3fps on iOS), so
// visual stroke widths are compensated by hand instead: a width of `w`
// CSS px is written as `w / (zoom scale × viewBox-to-CSS scale)`. Base
// feature paths inherit one group-level width; only the borders mesh,
// focus overlays (via their group), and highlighted paths carry their own.

/** Divisor turning a visual CSS-px width into an attribute width. */
function strokeDivisor(): number {
  return scaleK.value * viewScale.value || 1;
}

// Highlight (hover + focus) outline color for the SVG backend: the RAW
// theme value (default `var(--choropleth-highlight, light-dark(#000,
// #fff))`), applied via inline style so the browser resolves it live —
// SVG presentation attributes don't parse CSS functions. The canvas
// backend paints the probe-resolved `resolvedTheme.highlight` instead.
// On browsers without light-dark() the var()'s fallback is invalid at
// computed-value time and the stroke would compute to `none`, erasing
// the highlight; degrade to the light constant there, mirroring the
// resolver's adaptive gate.
const supportsLightDark =
  typeof CSS !== "undefined" &&
  typeof CSS.supports === "function" &&
  CSS.supports("color", "light-dark(#fff, #000)");
const highlightInlineStroke = computed(() => {
  if (props.theme?.highlight) return props.theme.highlight;
  return supportsLightDark
    ? mapThemeDefaults.highlight
    : `var(--choropleth-highlight, ${LIGHT_HIGHLIGHT})`;
});

/** Visual outline width for an in-place highlight (hover or focus). */
function highlightWidthFor(item?: FocusItem): number {
  return item?.strokeWidth ?? effectiveStrokeWidth.value + 1;
}

// ─── Canvas renderer: redraw, picking, tooltip anchors ───────────────────

function currentCanvasView(): CanvasView {
  const t = zoomTransform(svgRef.value!);
  return {
    dpr: (typeof window !== "undefined" && window.devicePixelRatio) || 1,
    meetScale: viewScale.value,
    offsetX: meetOffsetX,
    offsetY: meetOffsetY,
    zoom: { k: t.k, x: t.x, y: t.y },
  };
}

function canvasDrawState(): CanvasDrawState {
  const t = resolvedTheme.value;
  return {
    hatch: hatchLayout.value,
    strokeColor: t.stroke,
    strokeWidth: effectiveStrokeWidth.value,
    bordersColor: t.borders,
    bordersWidth: effectiveBordersWidth.value,
    countyBordersColor: t.countyBorders,
    // The LOD gate folds into the width: 0 disables the layer in
    // finishBasePass exactly like an explicit countyBordersWidth: 0.
    countyBordersWidth: countyBordersZoomVisible.value
      ? effectiveCountyBordersWidth.value
      : 0,
    hsaBordersColor: t.hsaBorders,
    hsaBordersWidth: effectiveHsaBordersWidth.value,
    outlineColor: t.outline,
    outlineWidth: effectiveOutlineWidth.value,
    background: t.background,
    highlightStroke: t.highlight,
    hoveredId: canvasHoveredId,
    focused: canvasFocused,
    overlays: canvasOverlays,
  };
}

// Direct rendering with an adaptive buffered fallback. With the canvas on
// its own compositor layer and feature outlines stroked as one path, a
// full county-scale pass rasters in single-digit milliseconds, so every
// frame renders the whole scene crisply. If a device proves slower (two
// consecutive full draws over SLOW_FRAME_MS), gesture frames fall back to
// blitting the last crisp render, refreshed at least every
// GESTURE_REFRESH_MS, and always sharpened at rest.
const SLOW_FRAME_MS = 24;
const GESTURE_REFRESH_MS = 350;
let slowDrawStreak = 0;
let fastDrawStreak = 0;
let rendererIsSlow = false;
// Canvas backing stores are sized in device pixels, and ResizeObserver
// doesn't fire when the window moves to a display with a different
// devicePixelRatio. Watch a resolution media query instead — it matches
// only the current DPR, so each change re-arms a fresh query (the
// standard trick), resizes the backing store, and redraws.
let dprQuery: MediaQueryList | null = null;

function armDprListener() {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return;
  }
  dprQuery?.removeEventListener("change", onDprChange);
  dprQuery = window.matchMedia(
    `(resolution: ${window.devicePixelRatio || 1}dppx)`,
  );
  dprQuery.addEventListener("change", onDprChange);
}

function onDprChange() {
  armDprListener();
  const canvas = canvasRef.value;
  const svgEl = svgRef.value;
  if (!isCanvas.value || !canvas || !svgEl) return;
  const rect = svgEl.getBoundingClientRect();
  if (rect.width) {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  // Synchronous: resizing the backing store above cleared it, so redraw now
  // rather than leaving it blank until the next frame.
  redrawNow();
}

// The last full base render (fills + outlines + borders + focus + overlays,
// but NOT the transient hover) is cached to this offscreen canvas along with
// the view it was rendered at. It backs two fast paths in drawNow: an exact
// blit when only the hover changed (base + view identical), and a scaled blit
// during slow-device gestures / resizes (base identical, view moving).
let snapshotCanvas: HTMLCanvasElement | null = null;
let snapshotView: CanvasView | null = null;
let lastFullDrawAt = 0;
// The base content (colors, geometry, focus, overlays, strokes) changed since
// the cached snapshot, so it can't be reused — force a full render. Hover,
// zoom, and resize do NOT dirty the base (only the hover-on-top or the view).
let baseDirty = true;
// Debounced crisp redraw after a slow-device resize settles.
const RESIZE_SETTLE_MS = 120;
let crispResizeTimer = 0;

/** Base content changed → the snapshot is stale; the next draw must be full. */
function markBaseDirty() {
  baseDirty = true;
}

/** Two views map canonical coords to device pixels identically. */
function sameCanvasView(a: CanvasView, b: CanvasView): boolean {
  return (
    a.dpr === b.dpr &&
    a.meetScale === b.meetScale &&
    a.offsetX === b.offsetX &&
    a.offsetY === b.offsetY &&
    a.zoom.k === b.zoom.k &&
    a.zoom.x === b.zoom.x &&
    a.zoom.y === b.zoom.y
  );
}

function blitSnapshot(
  ctx: CanvasRenderingContext2D,
  view: CanvasView,
  img: HTMLCanvasElement,
  imgView: CanvasView,
) {
  const off = (v: CanvasView, axis: "x" | "y") =>
    v.dpr *
    ((axis === "x" ? v.offsetX : v.offsetY) +
      v.meetScale * (axis === "x" ? v.zoom.x : v.zoom.y));
  const r =
    (view.dpr * view.meetScale * view.zoom.k) /
    (imgView.dpr * imgView.meetScale * imgView.zoom.k);
  ctx.setTransform(
    r,
    0,
    0,
    r,
    off(view, "x") - r * off(imgView, "x"),
    off(view, "y") - r * off(imgView, "y"),
  );
  ctx.drawImage(img, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Copy the just-drawn base (hover NOT yet applied) into the offscreen cache,
// tagged with the view it was rendered at. Must be called after drawBase but
// before drawHoverHighlight so the cache stays hover-free.
function captureBaseSnapshot(display: HTMLCanvasElement, view: CanvasView) {
  if (typeof document === "undefined") {
    snapshotView = null;
    return;
  }
  if (!snapshotCanvas) snapshotCanvas = document.createElement("canvas");
  if (snapshotCanvas.width !== display.width) {
    snapshotCanvas.width = display.width;
  }
  if (snapshotCanvas.height !== display.height) {
    snapshotCanvas.height = display.height;
  }
  const sctx = snapshotCanvas.getContext("2d");
  if (sctx && typeof sctx.drawImage === "function") {
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, snapshotCanvas.width, snapshotCanvas.height);
    sctx.drawImage(display, 0, 0);
    snapshotView = view;
  } else {
    snapshotView = null;
  }
}

function drawNow() {
  const display = canvasRef.value;
  if (!display) return;
  const ctx = display.getContext("2d");
  if (!ctx) return;
  const now = () =>
    typeof performance !== "undefined" ? performance.now() : 0;
  if (!scene) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, display.width, display.height);
    return;
  }
  const view = currentCanvasView();
  const canBlit = typeof ctx.drawImage === "function";

  // Fast hover path: only the hover highlight changed — the base content and
  // the view match the cache — so blit the cached base and redraw the single
  // highlight instead of re-filling every feature. Falls through to a full
  // render whenever the cache can't be trusted, so a miss is never wrong,
  // only slower.
  if (
    !baseDirty &&
    canBlit &&
    snapshotCanvas &&
    snapshotView &&
    snapshotCanvas.width === display.width &&
    snapshotCanvas.height === display.height &&
    sameCanvasView(view, snapshotView)
  ) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, display.width, display.height);
    ctx.drawImage(snapshotCanvas, 0, 0);
    if (canvasHoveredId) {
      drawHoverHighlight(ctx, scene, view, canvasDrawState(), canvasHoveredId);
    }
    return;
  }

  // Slow-device gesture fallback: the base is unchanged but the view is moving
  // (a live zoom), so blit it scaled between throttled crisp refreshes.
  if (
    !baseDirty &&
    rendererIsSlow &&
    isZooming &&
    canBlit &&
    snapshotCanvas &&
    snapshotView &&
    now() - lastFullDrawAt < GESTURE_REFRESH_MS
  ) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, display.width, display.height);
    blitSnapshot(ctx, view, snapshotCanvas, snapshotView);
    if (canvasHoveredId) {
      drawHoverHighlight(ctx, scene, view, canvasDrawState(), canvasHoveredId);
    }
    return;
  }

  // Full render: base pass (clears), then cache it, then hover on top.
  const t0 = now();
  drawBase(ctx, scene, view, canvasDrawState());
  const dt = now() - t0;
  lastFullDrawAt = t0 + dt;
  baseDirty = false;
  // Symmetric hysteresis: two consecutive slow full draws engage the
  // fallback, two consecutive fast ones release it — so a cold-start
  // hiccup (JIT warmup, first-paint contention) can't lock a fast device
  // into blurry gesture blits forever.
  if (dt > SLOW_FRAME_MS) {
    fastDrawStreak = 0;
    if (++slowDrawStreak >= 2) rendererIsSlow = true;
  } else {
    slowDrawStreak = 0;
    if (++fastDrawStreak >= 2) rendererIsSlow = false;
  }
  // Cache the hover-free base for the fast paths above (all devices — the
  // hover reuse needs it even on fast renderers), then draw hover on top.
  captureBaseSnapshot(display, view);
  if (canvasHoveredId) {
    drawHoverHighlight(ctx, scene, view, canvasDrawState(), canvasHoveredId);
  }
}

// rAF-coalesced: gesture zooms can emit several events per frame.
function requestRedraw() {
  if (!isCanvas.value || redrawFrame) return;
  redrawFrame = requestAnimationFrame(() => {
    redrawFrame = 0;
    drawNow();
  });
}

// Synchronous repaint for resize / DPR changes: those handlers resize the
// backing store (which clears it), so a deferred rAF redraw would leave the
// canvas blank for a frame — a drag-resize flashes in and out. Drawing now
// (and dropping any pending rAF so it can't double-draw) keeps it filled.
function redrawNow() {
  if (!isCanvas.value) return;
  if (redrawFrame) {
    cancelAnimationFrame(redrawFrame);
    redrawFrame = 0;
  }
  drawNow();
}

// After a slow-device resize drag stops, repaint crisply once.
function scheduleCrispResize() {
  if (typeof window === "undefined") return;
  if (crispResizeTimer) window.clearTimeout(crispResizeTimer);
  crispResizeTimer = window.setTimeout(() => {
    crispResizeTimer = 0;
    requestRedraw();
  }, RESIZE_SETTLE_MS);
}

// Resize the canvas backing store to the new svg box and repaint. The resize
// clears the backing store, so we always repaint in the same tick to avoid a
// blank frame. On a renderer measured as slow, a full redraw every drag tick
// would lag, so instead blit the cached base scaled to the new box (smooth,
// slightly soft) and defer one crisp redraw until the drag settles. Fast
// renderers (or before we've measured one as slow) just repaint crisply now.
function resizeCanvasSurface(rectWidth: number, rectHeight: number) {
  const canvas = canvasRef.value;
  if (!canvas) return;
  // Pin the canvas over the svg box, then size its backing store in device px.
  pinToSvgBox(canvas);
  const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
  canvas.width = Math.max(1, Math.round(rectWidth * dpr));
  canvas.height = Math.max(1, Math.round(rectHeight * dpr));

  if (
    rendererIsSlow &&
    !baseDirty &&
    scene &&
    snapshotCanvas &&
    snapshotView &&
    typeof document !== "undefined"
  ) {
    const ctx = canvas.getContext("2d");
    if (ctx && typeof ctx.drawImage === "function") {
      const view = currentCanvasView();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      blitSnapshot(ctx, view, snapshotCanvas, snapshotView);
      if (canvasHoveredId) {
        drawHoverHighlight(
          ctx,
          scene,
          view,
          canvasDrawState(),
          canvasHoveredId,
        );
      }
      scheduleCrispResize();
      return;
    }
  }
  redrawNow();
}

// Feature under a client point via the picking canvas — O(1) per query
// regardless of feature count. The zoom transform is unwound here; the
// picking bitmap itself is only rebuilt on geometry changes.
function pickFeatureAt(clientX: number, clientY: number): string | null {
  const svgEl = svgRef.value;
  if (!svgEl || !scene || !pickingCtx) return null;
  const p = clientToViewBox(clientX, clientY);
  if (!p) return null;
  const [mx, my] = zoomTransform(svgEl).invert(p);
  const idx = pickIndexAt(pickingCtx, scene, mx, my);
  return idx == null ? null : scene.items[idx].id;
}

// Client-coordinate center of a feature — the canvas-mode stand-in for a
// path element's getBoundingClientRect (tooltip anchoring).
function featureClientAnchor(featId: string): { x: number; y: number } | null {
  const svgEl = svgRef.value;
  const f = featuresById.value.get(featId);
  if (!svgEl || !f) return null;
  const [[x0, y0], [x1, y1]] = pathGenerator.value.bounds(f);
  const [vx, vy] = zoomTransform(svgEl).apply([(x0 + x1) / 2, (y0 + y1) / 2]);
  let ctm: DOMMatrix | null = null;
  try {
    ctm = svgEl.getScreenCTM();
  } catch {
    ctm = null;
  }
  if (!ctm) return null;
  return {
    x: ctm.a * vx + ctm.c * vy + ctm.e,
    y: ctm.b * vx + ctm.d * vy + ctm.f,
  };
}

function applyStrokeScale() {
  if (isCanvas.value) return; // stroke widths are computed at draw time
  const d = strokeDivisor();
  const eff = effectiveStrokeWidth.value;
  syncHatchPatterns();
  baseGroupRef.value?.setAttribute("stroke-width", String(eff / d));
  bordersPathEl?.setAttribute(
    "stroke-width",
    String(effectiveBordersWidth.value / d),
  );
  countyBordersPathEl?.setAttribute(
    "stroke-width",
    String(effectiveCountyBordersWidth.value / d),
  );
  hsaBordersPathEl?.setAttribute(
    "stroke-width",
    String(effectiveHsaBordersWidth.value / d),
  );
  outlinePathEl?.setAttribute(
    "stroke-width",
    String(effectiveOutlineWidth.value / d),
  );
  overlayGroupRef.value?.setAttribute("stroke-width", String((eff + 1.5) / d));
  for (const { el, strokeWidth } of overlayPathEls.values()) {
    if (strokeWidth != null) {
      el.setAttribute("stroke-width", String(strokeWidth / d));
    } else {
      el.removeAttribute("stroke-width");
    }
  }
  for (const [p, item] of focusedPathStyles) {
    p.setAttribute("stroke-width", String(highlightWidthFor(item) / d));
  }
  if (hoveredEl && !focusedPathStyles.has(hoveredEl)) {
    hoveredEl.setAttribute("stroke-width", String(highlightWidthFor() / d));
  }
}

function applyHighlightStroke(pathEl: SVGPathElement, item?: FocusItem) {
  // Bring path to top so its thicker border isn't clipped by neighbors.
  // Skip for overlay paths (they live above everything and own their
  // own z-order via syncOverlayPaths).
  const parent = pathEl.parentNode;
  if (parent && parent.lastChild !== pathEl) {
    moveKeepingFocus(pathEl, () => parent.appendChild(pathEl));
  }
  pathEl.setAttribute(
    "stroke-width",
    String(highlightWidthFor(item) / strokeDivisor()),
  );
  const id = pathEl.getAttribute("data-feat-id") ?? "";
  pathEl.style.stroke =
    item?.stroke ?? highlightFor(id) ?? highlightInlineStroke.value;
  applyDasharray(pathEl, item?.style);
}

function restoreDefaultStroke(pathEl: SVGPathElement) {
  // Dropping the attribute lets the path inherit the compensated width
  // from the base group again.
  pathEl.removeAttribute("stroke-width");
  pathEl.style.stroke = "";
  pathEl.setAttribute(
    "stroke",
    strokeFor(pathEl.getAttribute("data-feat-id") ?? ""),
  );
  pathEl.removeAttribute("stroke-dasharray");
  pathEl.removeAttribute("stroke-linecap");
  // applyHighlightStroke raised the path above the borders mesh, the
  // exterior outline, and the enlarged DC; lower it back so those layers
  // aren't left occluded. Order among ordinary feature paths doesn't
  // matter (they only meet at shared edges), but the enlarged DC overlaps
  // its neighbors' interiors and must stay on top — its path (last among
  // the features, before the meshes) is the preferred anchor. The position
  // check keeps bulk restores (updateStrokes) from moving paths that were
  // never raised.
  const dcPathEl =
    dcFeatureId.value != null
      ? (pathsByFeatureId.get(dcFeatureId.value) ?? null)
      : null;
  const anchor =
    dcPathEl ??
    countyBordersPathEl ??
    hsaBordersPathEl ??
    bordersPathEl ??
    outlinePathEl;
  if (
    anchor?.parentNode &&
    anchor.parentNode === pathEl.parentNode &&
    anchor.compareDocumentPosition(pathEl) & Node.DOCUMENT_POSITION_FOLLOWING
  ) {
    const parent = anchor.parentNode;
    moveKeepingFocus(pathEl, () => parent.insertBefore(pathEl, anchor));
  }
}

function setHover(pathEl: SVGPathElement) {
  if (hoveredEl === pathEl) return;
  if (hoveredEl && !focusedPathStyles.has(hoveredEl)) {
    // Restore previous hover unless it's also focused — focus keeps the
    // highlight on its own.
    restoreDefaultStroke(hoveredEl);
  }
  hoveredEl = pathEl;
  // Hover styling follows whatever focus styling is in effect (or the
  // defaults).
  applyHighlightStroke(pathEl, focusedPathStyles.get(pathEl));
}

// Renderer-agnostic hover entry point: canvas mode tracks an id and
// repaints; svg mode restyles the path element.
function setHoverId(featId: string) {
  // A feature takes the hover from a point, and the point's tooltip goes
  // with it: the feature may have none to replace it.
  if (hoveredPointId != null) hideTooltip();
  clearPointHover();
  if (isCanvas.value) {
    if (canvasHoveredId === featId) return;
    canvasHoveredId = featId;
    requestRedraw();
    return;
  }
  const p = pathsByFeatureId.get(featId);
  if (p) setHover(p);
}

function clearHover() {
  clearPointHover();
  if (isCanvas.value) {
    if (canvasHoveredId != null) {
      canvasHoveredId = null;
      // The hover highlight lives on the display layer, so dropping it
      // is just another cheap composite frame.
      requestRedraw();
      emit("stateHover", null);
    }
    hideTooltip();
    return;
  }
  if (hoveredEl) {
    const focusItem = focusedPathStyles.get(hoveredEl);
    if (focusItem == null) {
      restoreDefaultStroke(hoveredEl);
    } else {
      // Restore the focused styling (in case hover overwrote a dashed
      // or custom-styled item).
      applyHighlightStroke(hoveredEl, focusItem);
    }
    hoveredEl = null;
    emit("stateHover", null);
  }
  hideTooltip();
}

// ─── Keyboard access (svg renderer) ──────────────────────────────────────
//
// A roving tabindex makes the whole map one tab stop: the feature that last
// had focus (else the focused one, else the first by name) is the stop, and
// the arrow keys move focus through the features in name order. Focus shows
// the hover highlight and tooltip; Enter and Space select as a click does.
// Canvas mode has no per-feature elements, so it has no keyboard stops.

/** Feature ids in keyboard order: by name. */
let keyboardOrder: string[] = [];
/** The feature holding the map's tab stop. */
let rovingId: string | null = null;
/** The feature whose hover the keyboard established, if any. */
let keyboardHoverId: string | null = null;
/** A highlight is re-ordering the focused path; focus events are ours. */
let movingFocus = false;
/** A press came last, so the next focus is probably its own. */
let pointerFocusPending = false;

function isKeyboardFocus(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  try {
    return target.matches(":focus-visible");
  } catch {
    return false;
  }
}

// Raising or lowering a path re-inserts it, which drops focus from it.
function moveKeepingFocus(pathEl: SVGPathElement, move: () => void) {
  if (typeof document === "undefined" || document.activeElement !== pathEl) {
    move();
    return;
  }
  movingFocus = true;
  try {
    move();
    if (document.activeElement !== pathEl) {
      pathEl.focus({ preventScroll: true });
    }
  } finally {
    movingFocus = false;
  }
}

function syncRovingTabindex() {
  if (isCanvas.value) return;
  if (!props.keyboard) {
    for (const p of pathsByFeatureId.values()) p.removeAttribute("tabindex");
    return;
  }
  if (rovingId == null || !pathsByFeatureId.has(rovingId)) {
    let fallback: string | null = null;
    for (const id of focusedBaseIds(normalizedFocus.value)) {
      if (pathsByFeatureId.has(id)) {
        fallback = id;
        break;
      }
    }
    rovingId = fallback ?? keyboardOrder[0] ?? null;
  }
  for (const [id, p] of pathsByFeatureId) {
    p.setAttribute("tabindex", id === rovingId ? "0" : "-1");
  }
}

function setRovingId(featId: string) {
  if (featId === rovingId) return;
  if (rovingId != null) {
    pathsByFeatureId.get(rovingId)?.setAttribute("tabindex", "-1");
  }
  rovingId = featId;
  pathsByFeatureId.get(featId)?.setAttribute("tabindex", "0");
}

function showKeyboardHover(featId: string) {
  keyboardHoverId = featId;
  const anchor = featureClientAnchor(featId);
  establishHover(featId, anchor?.x ?? 0, anchor?.y ?? 0);
}

function onSvgPointerDown() {
  pointerFocusPending = true;
}

function onFeatureFocusIn(event: FocusEvent) {
  // A press that focused nothing leaves the flag set, so a Tab that
  // follows it is told apart by its focus ring.
  const fromPointer = pointerFocusPending && !isKeyboardFocus(event.target);
  pointerFocusPending = false;
  if (!props.keyboard || movingFocus) return;
  const featId = eventToFeatureId(event.target);
  if (!featId) return;
  setRovingId(featId);
  // A click focuses the path too; the pointer already has the hover.
  if (!fromPointer) showKeyboardHover(featId);
}

function onFeatureFocusOut(event: FocusEvent) {
  if (movingFocus) return;
  const next = event.relatedTarget;
  if (next instanceof Node && baseGroupRef.value?.contains(next)) return;
  if (keyboardHoverId == null) return;
  keyboardHoverId = null;
  clearHover();
}

/** Where an arrow, Home or End key moves a roving tab stop among
 * `count` items, or null for any other key. */
function rovingTarget(
  key: string,
  index: number,
  count: number,
): number | null {
  let next: number;
  if (key === "ArrowRight" || key === "ArrowDown") next = index + 1;
  else if (key === "ArrowLeft" || key === "ArrowUp") next = index - 1;
  else if (key === "Home") next = 0;
  else if (key === "End") next = count - 1;
  else return null;
  return Math.min(count - 1, Math.max(0, next));
}

function onFeatureKeydown(event: KeyboardEvent) {
  if (!props.keyboard) return;
  const featId = eventToFeatureId(event.target);
  if (!featId) return;
  if (event.key === "Enter" || event.key === " ") {
    const data = tooltipDataById.get(featId);
    if (!data) return;
    event.preventDefault();
    emitSelection(data);
    return;
  }
  const next = rovingTarget(
    event.key,
    keyboardOrder.indexOf(featId),
    keyboardOrder.length,
  );
  if (next == null) return;
  event.preventDefault();
  pointerFocusPending = false;
  const nextId = keyboardOrder[next];
  if (nextId === featId) {
    // At an end, or the tooltip was dismissed: show this feature's again.
    if (!tooltipVisible) showKeyboardHover(featId);
    return;
  }
  pathsByFeatureId.get(nextId)?.focus();
}

function setupKeyboardInteraction() {
  const svg = svgRef.value;
  const g = baseGroupRef.value;
  if (!svg || !g) return;
  svg.addEventListener("pointerdown", onSvgPointerDown, true);
  g.addEventListener("focusin", onFeatureFocusIn);
  g.addEventListener("focusout", onFeatureFocusOut);
  g.addEventListener("keydown", onFeatureKeydown);
}

function teardownKeyboardInteraction() {
  svgRef.value?.removeEventListener("pointerdown", onSvgPointerDown, true);
  const g = baseGroupRef.value;
  if (!g) return;
  g.removeEventListener("focusin", onFeatureFocusIn);
  g.removeEventListener("focusout", onFeatureFocusOut);
  g.removeEventListener("keydown", onFeatureKeydown);
}

// ─── Delegated event handlers (single set of listeners on the <g>) ───────

function eventToFeatureId(target: EventTarget | null): string | null {
  let el = target as Element | null;
  while (el && !(el as HTMLElement).dataset?.featId) el = el.parentElement;
  return el ? ((el as HTMLElement).dataset.featId ?? null) : null;
}

// Emits stateClick plus the baked-in click-to-focus toggle so
// `v-model:focus="ref"` Just Works: selecting the currently focused feature
// clears focus (emits null); selecting any other feature emits its id. With
// a `focus` array, any selection of a member clears everything — parents
// wanting fine-grained multi-select handle merging via `@update:focus`.
// Shared by the mouse-click and touch-tap paths.
function emitSelection(data: TooltipPayload) {
  emit("stateClick", { id: data.id, name: data.name, value: data.value });
  const wasFocused = focusedBaseIds(normalizedFocus.value).has(data.id);
  emit("update:focus", wasFocused ? null : data.id);
}

// Establish hover for a feature id: highlight + tooltip (when configured)
// + stateHover emit. Shared by the map's delegated mouseover and the
// state-label hit boxes, which resolve the id from a different source.
function establishHover(featId: string, clientX: number, clientY: number) {
  const data = tooltipDataById.get(featId);
  if (!data) return;
  setHoverId(featId);
  if (hasInteractiveTooltip.value) showTooltip(featId, clientX, clientY);
  emit("stateHover", { id: data.id, name: data.name, value: data.value });
}

function hoverFromEvent(me: MouseEvent) {
  const featId = featureIdFromEvent(me.target, me.clientX, me.clientY);
  if (!featId) return;
  // The pointer takes the hover over from the keyboard.
  keyboardHoverId = null;
  establishHover(featId, me.clientX, me.clientY);
}

// Click-select semantics shared by map features and the state-label hit
// boxes: on a zoomable map the select defers so a double-click stays a
// zoom, and the second click of a double-click cancels it.
function selectWithClickSemantics(select: () => void, detail: number) {
  if (props.zoom) {
    window.clearTimeout(pendingSelectTimer);
    pendingSelectTimer = 0;
    // detail > 1 is the second click of a double-click — that gesture is
    // a zoom (handled by d3), not a select.
    if (detail <= 1) {
      pendingSelectTimer = window.setTimeout(() => {
        pendingSelectTimer = 0;
        select();
      }, CLICK_SELECT_DELAY_MS);
    }
  } else {
    select();
  }
}

function onDelegatedEvent(event: Event) {
  if (pointEvents.has(event)) return;
  // Only hover is suppressed mid-gesture (stroke churn while the map
  // moves) and through the viewport settle window; clicks stay live —
  // even during zoom animations — since d3 already swallows genuine
  // post-drag clicks via clickDistance.
  if (event.type === "mouseover") {
    if (isZooming || isViewportSettling) return;
    hoverFromEvent(event as MouseEvent);
    return;
  }
  const me = event as MouseEvent;
  const featId = featureIdFromEvent(me.target, me.clientX, me.clientY);
  if (!featId) return;
  const data = tooltipDataById.get(featId);
  if (!data) return;
  selectWithClickSemantics(() => emitSelection(data), me.detail);
}

function onDelegatedMouseMove(event: MouseEvent) {
  if (pointEvents.has(event) || isZooming || isViewportSettling) return;
  // A resize/scroll dismissal can also swallow the browser's re-entry
  // mouseover (it lands inside the settle window), parking the cursor on
  // a feature with no hover and no boundary crossing coming — the first
  // real move after settle re-establishes it.
  if (!hoveredEl) {
    hoverFromEvent(event);
    return;
  }
  moveTooltip(event.clientX, event.clientY);
}

// The currently hovered feature id, whichever backend tracks it.
function hoveredFeatId(): string | null {
  return isCanvas.value ? canvasHoveredId : (hoveredEl?.dataset.featId ?? null);
}

function onDelegatedMouseOut(event: MouseEvent) {
  if (pointEvents.has(event)) return;
  const related = event.relatedTarget as Element | null;
  if (related && mapGroupRef.value?.contains(related)) return;
  // Crossing onto any element representing the hovered feature (a
  // state-label hit box carries data-feat-id like the paths do) keeps the
  // hover — that element re-establishes any other target itself.
  const relatedId = eventToFeatureId(related);
  if (relatedId && relatedId === hoveredFeatId()) return;
  clearHover();
}

// Canvas mode has no per-feature elements to delegate mouseover to —
// hover is resolved by picking on every mousemove instead (a 1px read
// from a CPU canvas; cheap even at mousemove rates).
function onCanvasMouseMove(event: MouseEvent) {
  // Settle-window suppression needs no recovery here: hover re-resolves
  // on the next real mousemove by picking.
  if (pointEvents.has(event) || isZooming || isViewportSettling) return;
  const featId = pickFeatureAt(event.clientX, event.clientY);
  if (featId === canvasHoveredId) {
    if (featId) moveTooltip(event.clientX, event.clientY);
    return;
  }
  if (!featId) {
    clearHover();
    return;
  }
  const data = tooltipDataById.get(featId);
  if (!data) return;
  setHoverId(featId);
  emit("stateHover", { id: data.id, name: data.name, value: data.value });
  if (hasInteractiveTooltip.value) {
    showTooltip(featId, event.clientX, event.clientY);
  }
}

function onCanvasMouseLeave() {
  clearHover();
}

// Renderer-agnostic feature resolution for pointer events.
function featureIdFromEvent(
  target: EventTarget | null,
  clientX: number,
  clientY: number,
): string | null {
  return isCanvas.value
    ? pickFeatureAt(clientX, clientY)
    : eventToFeatureId(target);
}

function onTouchStart(event: TouchEvent) {
  // Single-finger only — a second touch is a pinch-zoom, not a selection.
  if (event.touches.length !== 1) {
    tapStart = null;
    return;
  }
  const t = event.touches[0]!;
  tapStart = {
    x: t.clientX,
    y: t.clientY,
    time: event.timeStamp,
    featId: featureIdFromEvent(event.target, t.clientX, t.clientY),
    pointId: pointIdAtClient(t.clientX, t.clientY, POINT_TOUCH_SLOP_PX),
  };
}

function onTouchEnd(event: TouchEvent) {
  const start = tapStart;
  tapStart = null;
  // A second finger joined in — that's a pinch, not a tap.
  if (!start || event.touches.length > 0) return;
  const t = event.changedTouches[0];
  if (!t) return;
  // Moved too far (a pan) or held too long (a long-press) → not a tap.
  if (Math.abs(t.clientX - start.x) > TAP_SLOP) return;
  if (Math.abs(t.clientY - start.y) > TAP_SLOP) return;
  if (event.timeStamp - start.time > TAP_MAX_MS) return;
  // Inline touch map with zoom on (activate mode): a *double tap*
  // anywhere (features and background alike) is the zoom gesture —
  // expanding to fill the window by default, or zooming in place with
  // `touchExpand: false` (a pinch works there too). Single taps select,
  // deferred by the double-tap window so the second tap of a double tap
  // can cancel them — mirroring the desktop click debounce. Scroll mode
  // and the expanded view skip all of this: taps there select directly.
  if (
    props.zoom &&
    !isScrollMode.value &&
    isTouchDevice() &&
    !fullscreen.isFullscreen.value
  ) {
    // Suppress the synthetic click/hover the browser would replay from
    // this tap (and iOS's hover-first tap). Guard on cancelable: a
    // touchend fired while the page is mid-scroll is non-cancelable, and
    // preventDefault there is a no-op that only logs a console intervention.
    if (event.cancelable) event.preventDefault();
    const prev = lastTap;
    lastTap = { x: t.clientX, y: t.clientY, time: event.timeStamp };
    const isDoubleTap =
      prev != null &&
      event.timeStamp - prev.time <= CLICK_SELECT_DELAY_MS &&
      Math.abs(t.clientX - prev.x) <= DOUBLE_TAP_SLOP &&
      Math.abs(t.clientY - prev.y) <= DOUBLE_TAP_SLOP;
    if (isDoubleTap) {
      lastTap = null;
      window.clearTimeout(pendingSelectTimer);
      pendingSelectTimer = 0;
      if (props.touchExpand) {
        enterTouchZoom(t.clientX, t.clientY);
      } else {
        zoomInPlaceAt(t.clientX, t.clientY);
      }
      return;
    }
    if (start.pointId && tapPoint(start.pointId, true)) return;
    const data = start.featId ? tooltipDataById.get(start.featId) : undefined;
    if (!data) {
      // Background tap: dismiss any tap-hover state.
      clearHover();
      return;
    }
    // Highlight + tooltip respond instantly; only the selection emits
    // wait out the double-tap window.
    touchHover(data, t.clientX, t.clientY);
    window.clearTimeout(pendingSelectTimer);
    pendingSelectTimer = window.setTimeout(() => {
      pendingSelectTimer = 0;
      emitSelection(data);
    }, CLICK_SELECT_DELAY_MS);
    return;
  }
  if (start.pointId && pointsById.has(start.pointId)) {
    if (event.cancelable) event.preventDefault();
    tapPoint(start.pointId, false);
    return;
  }
  if (!start.featId) {
    clearHover();
    return;
  }
  const data = tooltipDataById.get(start.featId);
  if (!data) return;
  // Suppress the synthetic click/hover the browser would replay from this
  // tap, so selection fires exactly once and never via iOS's hover-first
  // tap. Guard on cancelable — a touchend fired mid page-scroll is
  // non-cancelable, and preventDefault there only logs an intervention.
  if (event.cancelable) event.preventDefault();
  touchHover(data, t.clientX, t.clientY);
  emitSelection(data);
}

// A tap doubles as the touch replacement for hover: apply the hover-style
// highlight, announce it, and show the tooltip. (Continuous hover
// *tracking* stays off on touch — see setupInteraction — this is the
// one-shot equivalent.)
function touchHover(data: TooltipPayload, clientX: number, clientY: number) {
  setHoverId(data.id);
  emit("stateHover", { id: data.id, name: data.name, value: data.value });
  if (!hasInteractiveTooltip.value) return;
  // Anchor to the feature, not the finger: element rects and fixed
  // positioning share the layout-viewport coordinate space, so this
  // stays put when the page itself is pinch-zoomed — Safari reports
  // touch client coords in *visual*-viewport space, which would skew a
  // finger-anchored tooltip. Also keeps it out from under the finger.
  if (isCanvas.value) {
    const anchor = featureClientAnchor(data.id);
    if (anchor) showTooltip(data.id, anchor.x, anchor.y);
    else showTooltip(data.id, clientX, clientY);
    return;
  }
  const pathEl = pathsByFeatureId.get(data.id);
  if (pathEl) {
    const rect = pathEl.getBoundingClientRect();
    showTooltip(
      data.id,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
  } else {
    showTooltip(data.id, clientX, clientY);
  }
}

function onTouchCancel() {
  tapStart = null;
}

// ─── Imperative SVG path management ──────────────────────────────────────
//
// 3,000+ counties are too many to round-trip through Vue's render scheduler
// on every reactive change. We build the SVG path tree once per feature set
// and mutate attributes directly when data/styling changes.

function makePath(d: string | null): SVGPathElement {
  const p = document.createElementNS(SVG_NS, "path") as SVGPathElement;
  if (d) p.setAttribute("d", d);
  return p;
}

// ─── Hatched fills (SVG backend) ─────────────────────────────────────────
// A hatched feature's path is filled with a line pattern, one per line
// color, and its scale color is painted by an underlay path beneath it. The
// feature path keeps its stroke, hover raise and pointer events as is.
const hatchDefsRef = ref<SVGDefsElement | null>(null);
const hatchIdBase = `choropleth-hatch-${useId()}`;
const hatchPatterns = new Map<string, SVGPatternElement>();
const hatchUnderlays = new Map<string, SVGPathElement>();
let hatchPatternCount = 0;

function hatchPatternFor(color: string): SVGPatternElement {
  let pattern = hatchPatterns.get(color);
  if (!pattern) {
    pattern = document.createElementNS(SVG_NS, "pattern");
    pattern.setAttribute("id", `${hatchIdBase}-${hatchPatternCount++}`);
    pattern.setAttribute("patternUnits", "userSpaceOnUse");
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("stroke", color);
    pattern.appendChild(line);
    hatchPatterns.set(color, pattern);
    syncHatchPattern(pattern);
  }
  if (!pattern.isConnected) hatchDefsRef.value?.appendChild(pattern);
  return pattern;
}

// One tile holds one horizontal line; the transform turns it to the hatch
// angle and undoes the map's scale, so the lines keep their CSS px size.
function syncHatchPattern(pattern: SVGPatternElement) {
  const { spacing, width, angle } = hatchLayout.value;
  pattern.setAttribute("width", String(spacing));
  pattern.setAttribute("height", String(spacing));
  pattern.setAttribute(
    "patternTransform",
    `scale(${1 / strokeDivisor()}) rotate(${-angle})`,
  );
  const line = pattern.firstElementChild!;
  line.setAttribute("x1", "0");
  line.setAttribute("x2", String(spacing));
  line.setAttribute("y1", String(spacing / 2));
  line.setAttribute("y2", String(spacing / 2));
  line.setAttribute("stroke-width", String(width));
}

function syncHatchPatterns() {
  for (const pattern of hatchPatterns.values()) syncHatchPattern(pattern);
}

function dropUnusedHatchPatterns() {
  if (hatchPatterns.size === 0) return;
  const used = new Set<string>();
  for (const p of pathsByFeatureId.values()) {
    used.add(p.getAttribute("fill") ?? "");
  }
  for (const [color, pattern] of hatchPatterns) {
    if (used.has(`url(#${pattern.id})`)) continue;
    pattern.remove();
    hatchPatterns.delete(color);
  }
}

// Where a new underlay goes: under its feature path, or, while that path
// is raised for a highlight, where the path comes back down to.
function hatchUnderlayAnchor(p: SVGPathElement): SVGPathElement {
  if (p !== hoveredEl && !focusedPathStyles.has(p)) return p;
  const dcPathEl =
    dcFeatureId.value != null
      ? (pathsByFeatureId.get(dcFeatureId.value) ?? null)
      : null;
  return (
    (dcPathEl !== p ? dcPathEl : null) ??
    countyBordersPathEl ??
    hsaBordersPathEl ??
    bordersPathEl ??
    outlinePathEl ??
    p
  );
}

/** Paint a feature path's fill: its scale color, hatched or plain. */
function paintFill(id: string, p: SVGPathElement) {
  const fill = colorFor(id);
  const hatch = hatchColorFor(id, fill);
  let underlay = hatchUnderlays.get(id);
  if (!hatch) {
    p.setAttribute("fill", fill);
    if (underlay) {
      underlay.remove();
      hatchUnderlays.delete(id);
    }
    return;
  }
  p.setAttribute("fill", `url(#${hatchPatternFor(hatch).id})`);
  if (!underlay) {
    underlay = makePath(p.getAttribute("d"));
    underlay.setAttribute("class", "choropleth-hatch-underlay");
    underlay.setAttribute("stroke", "none");
    underlay.setAttribute("pointer-events", "none");
    underlay.setAttribute("aria-hidden", "true");
    const anchor = hatchUnderlayAnchor(p);
    anchor.parentNode?.insertBefore(underlay, anchor);
    hatchUnderlays.set(id, underlay);
  }
  underlay.setAttribute("fill", fill);
}

// ─── City markers overlay ────────────────────────────────────────────────
const CITY_LABEL_PX = 11;
const CITY_DOT_PX = 2.4;
const CITY_LABEL_GAP_PX = 3;
// Halo widths (px). Set as attributes, not CSS, so they scale with viewScale
// like font-size and stay a constant on-screen thickness under any map size.
const CITY_MARKER_HALO_PX = 0.9;
const CITY_LABEL_HALO_PX = 2.6;

// Marker-layer theme styling. The layer is SVG in both renderers, so
// colors apply as inline CSS custom properties (the browser resolves
// var() / light-dark() and follows theme flips on its own — no probe
// involved); opacity goes on the group. JS values override any
// stylesheet-level `--choropleth-city-*` override, matching the rest of
// the theme.
const cityLayerStyle = computed(() => {
  const t = props.theme;
  const style: Record<string, string> = {};
  if (t?.markerColor) {
    style["--choropleth-city-marker"] = t.markerColor;
    style["--choropleth-city-label-color"] = t.markerColor;
  }
  if (t?.markerHalo) style["--choropleth-city-halo"] = t.markerHalo;
  if (t?.markerOpacity != null) style.opacity = String(t.markerOpacity);
  return style;
});

// Pin an absolutely-positioned overlay (the canvas backend, or the city svg)
// exactly over the interaction svg's box. The wrapper can include an in-flow
// header (title/legend) above the map, so the svg doesn't start at the wrapper
// top; derive the offset from the two rects (svg elements have no offsetTop).
function pinToSvgBox(el: HTMLElement | SVGElement | null): void {
  const svgEl = svgRef.value;
  const wrapper = containerRef.value;
  if (!el || !svgEl || !wrapper) return;
  const wrapRect = wrapper.getBoundingClientRect();
  const svgRect = svgEl.getBoundingClientRect();
  // Offsets are from the wrapper's scroll origin: expanded at a size bigger
  // than the window, the wrapper scrolls.
  el.style.top = `${svgRect.top - wrapRect.top + wrapper.scrollTop}px`;
  el.style.left = `${svgRect.left - wrapRect.left + wrapper.scrollLeft}px`;
  el.style.width = `${svgRect.width}px`;
  el.style.height = `${svgRect.height}px`;
}

// Project + place city markers and paint them into cityLayerRef. Runs in JS
// (not via the mapGroup transform) so it's identical across svg/canvas mode.
// rAF-coalesced through scheduleOverlayLayout — safe to call on every zoom
// frame.
function renderCityLayer() {
  const g = cityLayerRef.value;
  if (!g) return;
  clearChildren(g);

  const cities = usCities.value;
  const proj = mapProjection.value;
  if (!cities || cities.length === 0 || !proj) return;

  const t = overlayTransform();
  // Level-of-detail: on a zoomable map, each city shows only once zoomed to its
  // `minZoom` (falling back to the `citiesMinZoom` prop), so bigger cities can
  // appear first and more reveal as you zoom in. A static map (zoom off) can't
  // zoom, so all its cities always show. (The layer was already cleared above.)
  const visible = props.zoom
    ? cities.filter((c) => t.k >= (c.minZoom ?? props.citiesMinZoom))
    : cities;
  if (visible.length === 0) return;
  const placed = layoutCities(
    visible,
    (coord) => proj(coord),
    { k: t.k, x: t.x, y: t.y },
    {
      width: width.value,
      height: height.value,
      viewScale: viewScale.value,
      labelPx: CITY_LABEL_PX,
      dotPx: CITY_DOT_PX,
      gapPx: CITY_LABEL_GAP_PX,
      // A letterboxed view (fullscreen on a portrait phone) shows canonical
      // space beyond the viewBox — widen the cull so dots there still render.
      margin: 4 + Math.max(meetOffsetX, meetOffsetY) / (viewScale.value || 1),
    },
  );

  const vs = viewScale.value || 1;
  const font = CITY_LABEL_PX / vs;
  const markerHalo = (props.theme?.markerHaloWidth ?? CITY_MARKER_HALO_PX) / vs;
  const labelHalo = CITY_LABEL_HALO_PX / vs;
  const frag = document.createDocumentFragment();
  for (const c of placed) {
    const marker = document.createElementNS(SVG_NS, "circle");
    marker.setAttribute("cx", String(c.x));
    marker.setAttribute("cy", String(c.y));
    marker.setAttribute("r", String(c.radius));
    marker.setAttribute("class", "choropleth-city-dot");
    marker.setAttribute("stroke-width", String(markerHalo));
    frag.appendChild(marker);

    if (c.label) {
      const text = document.createElementNS(SVG_NS, "text");
      text.setAttribute("x", String(c.label.x));
      text.setAttribute("y", String(c.label.y));
      text.setAttribute("text-anchor", c.label.anchor);
      text.setAttribute("dominant-baseline", "central");
      text.setAttribute("font-size", String(font));
      text.setAttribute("stroke-width", String(labelHalo));
      text.setAttribute(
        "class",
        c.capital
          ? "choropleth-city-label choropleth-city-label-capital"
          : "choropleth-city-label",
      );
      text.textContent = c.name;
      frag.appendChild(text);
    }
  }
  g.appendChild(frag);
}

// rAF-coalesced: zoom/pan can fire several events per frame, and the v-if
// overlay isn't in the DOM until after Vue's patch, which rAF defers past.
// One frame drives every overlay layer (cities, state labels, points and
// annotations). The overlay is pinned to the map svg's box BEFORE any layer
// mutates the DOM, so
// getBoundingClientRect reads the settled layout instead of one the
// removeChild loops would dirty (which would force a synchronous reflow
// every zoom frame). The box only changes on resize / header toggle.
function scheduleOverlayLayout() {
  if (overlayLayoutFrame) return;
  overlayLayoutFrame = requestAnimationFrame(() => {
    overlayLayoutFrame = 0;
    // A header that changes height moves the svg without resizing it.
    pinToSvgBox(canvasRef.value);
    pinToSvgBox(cityOverlayRef.value);
    renderCityLayer();
    renderStateLabelLayer();
    renderPointLayer();
    syncAnnotationZoom();
  });
}

function clearChildren(el: Element) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

// The current zoom transform, shared by both overlay renderers.
function overlayTransform(): ZoomTransformLike {
  return svgRef.value ? zoomTransform(svgRef.value) : { k: 1, x: 0, y: 0 };
}

// ─── State-abbreviation labels (stateLabels) ─────────────────────────────
const STATE_LABEL_PX = 11.5;
const STATE_LABEL_HALO_PX = 2.6;
const STATE_LABEL_FIT_PAD_PX = 3;
const STATE_LABEL_GAP_PX = 5;
const STATE_LEADER_WIDTH_PX = 1;
// Labels shrink with the rendered map instead of staying a fixed px size:
// on a small inline map an 11.5px label dwarfs the states, turning most of
// the country into a tangle of callouts. Cap the label's size relative to
// the map (canonical units), with a floor so text stays legible.
const STATE_LABEL_MAX_CANONICAL = 18;
const STATE_LABEL_MIN_PX = 6.5;
function stateLabelPx(vs: number): number {
  return Math.min(
    STATE_LABEL_PX,
    Math.max(STATE_LABEL_MIN_PX, STATE_LABEL_MAX_CANONICAL * vs),
  );
}

// Per-state projected geometry for the label layout, rebuilt only when the
// projection refits (state/geoType/tightFit/topology) — every zoom frame
// reuses it, transforming sample points instead of re-projecting rings.
// Labels always mark *states* (from the topology's `states` object), so
// they work on county/HSA base maps too; single-state mode labels only the
// scoped state.
const stateLabelGeometry = computed<StateLabelFeature[]>(() => {
  if (!usStateLabels.value) return [];
  const proj = mapProjection.value;
  const path = pathGenerator.value;
  const feats = stateFips.value
    ? stateOutlineFeature.value
      ? [stateOutlineFeature.value]
      : []
    : statesFeatures.value;
  const out: StateLabelFeature[] = [];
  for (const f of feats) {
    const geom = f.geometry;
    if (!geom) continue;
    const id = String(f.id).padStart(2, "0");
    const abbr = fipsToStateAbbr[id];
    if (!abbr) continue;
    const b = path.bounds(f as GeoJSON.Feature);
    const c = path.centroid(f as GeoJSON.Feature);
    if (!Number.isFinite(b[0][0]) || !Number.isFinite(c[0])) continue;
    const polys =
      geom.type === "Polygon"
        ? [geom.coordinates]
        : geom.type === "MultiPolygon"
          ? geom.coordinates
          : [];
    // Decimate in lon/lat before projecting — the label hit tests only need
    // coarse coastline fidelity, and this caps the per-refit projection work.
    const rings: [number, number][][] = [];
    let best: { area: number; cx: number; cy: number } | null = null;
    for (const poly of polys) {
      const outer = poly[0] as [number, number][] | undefined;
      if (!outer) continue;
      const projected: [number, number][] = [];
      for (const pt of decimateRing(outer)) {
        const p = proj(pt);
        if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
          projected.push([p[0], p[1]]);
        }
      }
      if (projected.length < 3) continue;
      rings.push(projected);
      const rc = ringAreaCentroid(projected);
      if (!best || rc.area > best.area) best = rc;
    }
    if (rings.length === 0) continue;
    out.push({
      id,
      abbr,
      centroid: [c[0], c[1]],
      anchor: best ? [best.cx, best.cy] : [c[0], c[1]],
      bounds: { x0: b[0][0], y0: b[0][1], x1: b[1][0], y1: b[1][1] },
      rings,
    });
  }
  return out;
});

// The fill an inside label sits on, for contrast-picking its text color —
// only meaningful when the state renders as ONE states-level feature (a
// states base map, or a mixed-level row re-tiling this state at "states").
// Null when the state is tiled into counties/HSAs under the label; the
// default halo styling applies there instead.
function stateLabelFill(stateId: string): string | null {
  const level = geoOverrides.value.get(stateId) ?? props.geoType;
  return level === "states" ? colorFor(stateId) : null;
}

// ── State-label hit boxes: hover/click proxies for their state ──────────
// One delegated listener set on the templated label <g> (matching the
// map's own delegation pattern) — the hit rects carry data-feat-id like
// the feature paths, so `eventToFeatureId` resolves them, and the handlers
// reuse the map's hover/tooltip/select machinery (establishHover,
// selectWithClickSemantics). Both backends behave exactly as if the state
// itself were hovered.
function onLabelHitOver(event: MouseEvent) {
  if (claimedByPoint(event) || isZooming || isViewportSettling) return;
  const id = eventToFeatureId(event.target);
  if (!id) return;
  if (hoveredFeatId() === id) {
    // Crossed in from the state itself — hover is already live.
    moveTooltip(event.clientX, event.clientY);
    return;
  }
  establishHover(id, event.clientX, event.clientY);
}

function onLabelHitMove(event: MouseEvent) {
  if (claimedByPoint(event) || isZooming || isViewportSettling) return;
  if (hoveredFeatId() !== eventToFeatureId(event.target)) {
    // A settle-window dismissal can swallow the entry mouseover, exactly
    // as on the map itself — re-establish from the first real move.
    onLabelHitOver(event);
    return;
  }
  moveTooltip(event.clientX, event.clientY);
}

function onLabelHitOut(event: MouseEvent) {
  if (claimedByPoint(event)) return;
  const id = eventToFeatureId(event.target);
  // Crossing from the label onto its own state keeps the hover (svg mode
  // resolves the destination path, canvas mode picks at the exit point);
  // any other destination re-establishes hover itself.
  const relatedId = isCanvas.value
    ? pickFeatureAt(event.clientX, event.clientY)
    : eventToFeatureId(event.relatedTarget);
  if (id && relatedId === id) return;
  clearHover();
}

function onLabelHitClick(event: MouseEvent) {
  if (claimedByPoint(event)) return;
  const id = eventToFeatureId(event.target);
  const data = id ? tooltipDataById.get(id) : undefined;
  if (data) selectWithClickSemantics(() => emitSelection(data), event.detail);
}

// Place + paint the state-abbreviation labels. Same coordinate model as the
// city layer: positions apply the zoom transform in JS, sizes divide by
// viewScale, so labels keep a constant on-screen size in both backends and
// re-fit (inside vs callout) as the map zooms.
function renderStateLabelLayer() {
  const g = stateLabelLayerRef.value;
  if (!g) return;
  clearChildren(g);
  // Empty whenever the prop is off (stateLabelGeometry gates on it).
  const geometry = stateLabelGeometry.value;
  if (geometry.length === 0) return;

  const vs = viewScale.value || 1;
  const labelPx = stateLabelPx(vs);
  // Halo, leader, and pads scale with the label so small text isn't drowned.
  const scale = labelPx / STATE_LABEL_PX;
  const t = overlayTransform();
  // An xMidYMid-meet letterboxed view (fullscreen on a portrait phone)
  // shows canonical space beyond the viewBox; labels must cull/clamp
  // against what's actually visible. Meet offsets are CSS px.
  const mx = meetOffsetX / vs;
  const my = meetOffsetY / vs;
  const placed = layoutStateLabels(
    geometry,
    { k: t.k, x: t.x, y: t.y },
    {
      width: width.value,
      height: height.value,
      viewport: {
        x0: -mx,
        y0: -my,
        x1: width.value + mx,
        y1: height.value + my,
      },
      viewScale: vs,
      labelPx,
      fitPadPx: STATE_LABEL_FIT_PAD_PX * scale,
      gapPx: STATE_LABEL_GAP_PX * scale,
    },
  );

  const font = labelPx / vs;
  const halo = (STATE_LABEL_HALO_PX * scale) / vs;
  const leaderW = (STATE_LEADER_WIDTH_PX * scale) / vs;
  // Each label's box is a hover/click proxy for its state — hover highlight
  // + stateHover always (matching the map, which highlights without a
  // tooltip), tooltip only when one is configured (inside the handlers) —
  // most useful for callouts, whose labels sit over open background. Mouse
  // only: on touch the rects would sit above the interaction svg and
  // swallow the taps that feed the map's own gesture handling, so they
  // aren't created at all. Gated per state on `tooltipDataById`, so labels
  // over states that aren't rendered as one states-level feature
  // (county/HSA tiles) stay inert.
  const interactive = !isTouchDevice();
  const hitPad = 2 / vs;
  const labelH = font * LINE_HEIGHT;
  const frag = document.createDocumentFragment();
  for (const p of placed) {
    if (p.leader) {
      const line = document.createElementNS(SVG_NS, "line");
      line.setAttribute("x1", String(p.leader.x1));
      line.setAttribute("y1", String(p.leader.y1));
      line.setAttribute("x2", String(p.leader.x2));
      line.setAttribute("y2", String(p.leader.y2));
      line.setAttribute("class", "choropleth-state-leader");
      line.setAttribute("stroke-width", String(leaderW));
      line.setAttribute("data-state", p.id);
      frag.appendChild(line);
    }
    if (interactive && tooltipDataById.has(p.id)) {
      const box = boxFor(p.x, p.y, p.w, labelH, p.anchor);
      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", String(box.x0 - hitPad));
      rect.setAttribute("y", String(box.y0 - hitPad));
      rect.setAttribute("width", String(p.w + 2 * hitPad));
      rect.setAttribute("height", String(labelH + 2 * hitPad));
      rect.setAttribute("fill", "none");
      rect.setAttribute("class", "choropleth-state-label-hit");
      rect.setAttribute("data-feat-id", p.id);
      frag.appendChild(rect);
    }
    const text = document.createElementNS(SVG_NS, "text");
    text.setAttribute("data-state", p.id);
    text.setAttribute("x", String(p.x));
    text.setAttribute("y", String(p.y));
    text.setAttribute("text-anchor", p.anchor);
    text.setAttribute("dominant-baseline", "central");
    text.setAttribute("font-size", String(font));
    let cls = `choropleth-state-label choropleth-state-label-${p.placement}`;
    // Inside labels sit on their state's fill: pick dark/light text by the
    // fill's WCAG luminance, with no halo (a halo would blur against the
    // matching fill). Callouts — and any fill we can't resolve to RGB —
    // keep the scheme-independent dark-text + white-halo default.
    const fill = p.placement === "inside" ? stateLabelFill(p.id) : null;
    if (fill && resolveColorToRgb(fill)) {
      // resolveColorToRgb is cached, so the second resolve inside
      // pickContrastColor is free.
      text.style.fill = pickContrastColor(
        fill,
        "var(--choropleth-state-label-light, #fff)",
        "var(--choropleth-state-label-dark, #1a1a1a)",
      );
    } else {
      text.setAttribute("stroke-width", String(halo));
      cls += " choropleth-state-label-halo";
    }
    text.setAttribute("class", cls);
    text.textContent = p.abbr;
    frag.appendChild(text);
  }
  g.appendChild(frag);
}

// ─── Points overlay (points) ─────────────────────────────────────────────
// One <circle> per point in the overlay svg, so the layer is identical in
// both renderers. The overlay takes no pointer events (panning and zooming
// have to work through a circle), so hover and click hit-test the pointer
// against the last layout instead. The circles are kept across frames, with
// only their positions rewritten, so keyboard focus survives a zoom.
const POINT_LABEL_PX = 11;
const POINT_LABEL_MIN_PX = 8;
const POINT_LABEL_HALO_PX = 2.6;
const POINT_LABEL_GAP_PX = 3;
const POINT_STROKE_PX = 1;
const POINT_HOVER_STROKE_PX = 1;
const POINT_HIT_SLOP_PX = 3;
const POINT_TOUCH_SLOP_PX = 10;
const POINT_POINTER_EVENTS = [
  "mousemove",
  "mouseover",
  "mouseout",
  "click",
] as const;

// Marks sized in px (point radii and labels, annotation text and offsets)
// shrink with a map rendered narrower than this many px per canonical unit,
// so they don't swamp a small map. Same breakpoint as the state labels.
const OVERLAY_FULL_SIZE_SCALE = 0.64;
const OVERLAY_MIN_SHRINK = 0.5;
function overlayShrink(vs: number): number {
  return Math.min(
    1,
    Math.max(OVERLAY_MIN_SHRINK, vs / OVERLAY_FULL_SIZE_SCALE),
  );
}

interface ResolvedPoint extends PointPayload {
  /** Radius in CSS px on a full-size map. */
  radiusPx: number;
  /** The point's own style over its category's. */
  style: PointStyle;
  /** Accessible name. */
  label: string;
}

const pointMarksRef = ref<SVGGElement | null>(null);
const pointLabelsRef = ref<SVGGElement | null>(null);

const hasPoints = computed(() => (props.points?.length ?? 0) > 0);
const pointMaxValue = computed(() => maxPointValue(props.points ?? []));

// One entry per id: a repeated id keeps its first point.
const resolvedPoints = computed<ResolvedPoint[]>(() => {
  const categories = new Map(
    (props.pointCategories ?? []).map((category) => [category.value, category]),
  );
  const maxValue = pointMaxValue.value;
  const byId = new Map<string, ResolvedPoint>();
  (props.points ?? []).forEach((point, index) => {
    const id = point.id ?? String(index);
    if (byId.has(id)) return;
    const category =
      point.category != null ? categories.get(point.category) : undefined;
    byId.set(id, {
      id,
      point,
      category,
      label: pointText({ point, category }) || "Point",
      radiusPx: pointRadiusPx(point.value, props.pointSize, maxValue),
      style: {
        fill: point.fill ?? category?.fill,
        fillOpacity: point.fillOpacity ?? category?.fillOpacity,
        stroke: point.stroke ?? category?.stroke,
        strokeWidth: point.strokeWidth ?? category?.strokeWidth,
      },
    });
  });
  return [...byId.values()];
});
const drawnPoints = computed(() => resolvedPoints.value.map((r) => r.point));

const pointPayload = ({ id, point, category }: PointPayload): PointPayload => ({
  id,
  point,
  category,
});

/** A point in words: its accessible name and its default tooltip. */
function pointText({ point, category }: Omit<PointPayload, "id">): string {
  const parts: string[] = [];
  const value =
    point.value == null ? undefined : formatTooltipValue(point.value);
  if (point.name) {
    parts.push(value == null ? point.name : `${point.name}: ${value}`);
  } else if (value != null) {
    parts.push(value);
  }
  // Its group: the category's label, or `pointLabel` without a category.
  const group = category
    ? (category.label ?? category.value)
    : props.pointLabel;
  if (group) parts.push(group);
  return parts.join(", ");
}

// Points show a tooltip without being asked: a dot has no other way to say
// what it is. `tooltipTrigger: "none"` still turns it off.
const pointTooltipEnabled = computed(
  () => hasPoints.value && props.tooltipTrigger !== "none",
);
// A feature's native <title> tooltip stands in for an interactive one. Not
// under point tooltips: the browser would show the title of the feature
// beneath a hovered point next to the point's own tooltip.
// Decided by `points` being passed, not by its length, so a list that
// empties and fills again doesn't rebuild every path.
const usesNativeTitles = computed(
  () =>
    !hasInteractiveTooltip.value &&
    (props.points == null || props.tooltipTrigger === "none"),
);

// Bookkeeping for the last layout. Plain state, like the path maps above.
const pointEls = new Map<string, SVGCircleElement>();
const pointsById = new Map<string, ResolvedPoint>();
/** Point ids in keyboard order: the order of `points`. */
let pointOrder: string[] = [];
/** What the circles were last built from: a change to either rebuilds. */
let laidOutPoints: ResolvedPoint[] | null = null;
let laidOutProjection: unknown = null;
let placedPoints: PlacedPoint[] = [];
let hoveredPointId: string | null = null;
/** The point holding the layer's tab stop. */
let pointRovingId: string | null = null;
/** The point whose hover the keyboard established, if any. */
let keyboardPointId: string | null = null;
/** A rebuild is replacing the focused circle; focus events are ours. */
let movingPointFocus = false;
/** Events a point has claimed; the feature handlers leave these alone. */
const pointEvents = new WeakSet<Event>();

function pointStrokePx(resolved: ResolvedPoint): number {
  const base =
    resolved.style.strokeWidth ??
    props.theme?.pointStrokeWidth ??
    POINT_STROKE_PX;
  return resolved.id === hoveredPointId ? base + POINT_HOVER_STROKE_PX : base;
}

function syncPointStroke(id: string) {
  const el = pointEls.get(id);
  const resolved = pointsById.get(id);
  if (!el || !resolved) return;
  el.classList.toggle("is-active", id === hoveredPointId);
  el.setAttribute(
    "stroke-width",
    String(pointStrokePx(resolved) / (viewScale.value || 1)),
  );
}

function pointIdAtClient(
  clientX: number,
  clientY: number,
  slopPx = POINT_HIT_SLOP_PX,
): string | null {
  if (placedPoints.length === 0 || !laidOutPoints) return null;
  const p = clientToViewBox(clientX, clientY);
  if (!p) return null;
  const slop = slopPx / (viewScale.value || 1);
  const hit = pointAt(placedPoints, p[0], p[1], slop);
  return hit ? (laidOutPoints[hit.index]?.id ?? null) : null;
}

/** Client-coordinate center of a point, to anchor its tooltip without a
 * pointer. */
function pointClientAnchor(id: string): { x: number; y: number } | null {
  const rect = pointEls.get(id)?.getBoundingClientRect();
  if (!rect) return null;
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function pointTooltipData(resolved: ResolvedPoint): ChoroplethTooltipData {
  return {
    id: resolved.id,
    name: resolved.point.name ?? "",
    value: resolved.point.value,
    feature: null,
    point: pointPayload(resolved),
  };
}

/** Hover a point. Without a pointer the tooltip anchors at its center. */
function setPointHover(id: string, at = pointClientAnchor(id)) {
  const resolved = pointsById.get(id);
  if (!resolved) return;
  if (hoveredPointId !== id) {
    // Moving between points emits the new one alone, as moving between
    // features does; a feature's hover is dropped with its own emit.
    const previous = hoveredPointId;
    hoveredPointId = null;
    keyboardHoverId = null;
    clearHover();
    hoveredPointId = id;
    if (previous != null) syncPointStroke(previous);
    syncPointStroke(id);
    emit("pointHover", pointPayload(resolved));
  }
  const hasContent = hasPointTooltipSlot.value || pointText(resolved) !== "";
  if (pointTooltipEnabled.value && hasContent) {
    showTooltipData(pointTooltipData(resolved), at?.x ?? 0, at?.y ?? 0);
  }
}

/** Drop the point hover. The tooltip is the caller's to hide. */
function clearPointHover() {
  keyboardPointId = null;
  if (hoveredPointId == null) return;
  const previous = hoveredPointId;
  hoveredPointId = null;
  syncPointStroke(previous);
  emit("pointHover", null);
}

function onPointPointer(event: MouseEvent) {
  if (placedPoints.length === 0) return;
  const isClick = event.type === "click";
  const suppressed = !isClick && (isZooming || isViewportSettling);
  const id = suppressed ? null : pointIdAtClient(event.clientX, event.clientY);
  if (id == null) {
    // Off every point: the features under the pointer get this event.
    if (!isClick && hoveredPointId != null) {
      clearPointHover();
      hideTooltip();
    }
    return;
  }
  const resolved = pointsById.get(id);
  if (!resolved) return;
  if (event.type === "mouseout") {
    // Over a point, a mouseout crossed a feature edge under it and is the
    // point's. One that leaves the map is the feature's to clear on.
    const next = event.relatedTarget;
    const onMap =
      next instanceof Node &&
      (svgRef.value?.contains(next) || cityOverlayRef.value?.contains(next));
    if (onMap) pointEvents.add(event);
    return;
  }
  pointEvents.add(event);
  if (isClick) {
    selectWithClickSemantics(
      () => emit("pointClick", pointPayload(resolved)),
      event.detail,
    );
    return;
  }
  if (id === hoveredPointId) moveTooltip(event.clientX, event.clientY);
  else setPointHover(id, { x: event.clientX, y: event.clientY });
}

/** For handlers outside the map svg (the state-label hit boxes), which the
 * svg's own point listeners never see. */
function claimedByPoint(event: MouseEvent): boolean {
  onPointPointer(event);
  return pointEvents.has(event);
}

function onPointLeave(event: MouseEvent) {
  if (hoveredPointId == null || keyboardPointId != null) return;
  // Onto a state-label hit box: its handlers re-resolve the point.
  const next = event.relatedTarget;
  if (next instanceof Node && cityOverlayRef.value?.contains(next)) return;
  clearPointHover();
  hideTooltip();
}

/** A tap on a point: hover it, then select, after the double-tap window
 * when a second tap could still make this a zoom. */
function tapPoint(id: string, deferSelect: boolean): boolean {
  const resolved = pointsById.get(id);
  if (!resolved) return false;
  setPointHover(id);
  const select = () => {
    pendingSelectTimer = 0;
    emit("pointClick", pointPayload(resolved));
  };
  window.clearTimeout(pendingSelectTimer);
  if (deferSelect) {
    pendingSelectTimer = window.setTimeout(select, CLICK_SELECT_DELAY_MS);
  } else {
    select();
  }
  return true;
}

// ── Keyboard access: the points are one tab stop, as the features are ───
function eventToPointId(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return (
    target.closest("[data-point-id]")?.getAttribute("data-point-id") ?? null
  );
}

function syncPointTabindex() {
  if (!props.keyboard) {
    for (const el of pointEls.values()) el.removeAttribute("tabindex");
    return;
  }
  if (pointRovingId == null || !pointEls.has(pointRovingId)) {
    pointRovingId = pointOrder[0] ?? null;
  }
  for (const [id, el] of pointEls) {
    el.setAttribute("tabindex", id === pointRovingId ? "0" : "-1");
  }
}

function showPointKeyboardHover(id: string) {
  setPointHover(id);
  keyboardPointId = id;
}

function onPointFocusIn(event: FocusEvent) {
  if (!props.keyboard || movingPointFocus) return;
  const id = eventToPointId(event.target);
  if (!id) return;
  pointRovingId = id;
  syncPointTabindex();
  showPointKeyboardHover(id);
}

function onPointFocusOut(event: FocusEvent) {
  if (movingPointFocus) return;
  const next = event.relatedTarget;
  if (next instanceof Node && pointMarksRef.value?.contains(next)) return;
  if (keyboardPointId == null) return;
  clearPointHover();
  hideTooltip();
}

function onPointKeydown(event: KeyboardEvent) {
  if (!props.keyboard) return;
  const id = eventToPointId(event.target);
  if (!id) return;
  if (event.key === "Enter" || event.key === " ") {
    const resolved = pointsById.get(id);
    if (!resolved) return;
    event.preventDefault();
    emit("pointClick", pointPayload(resolved));
    return;
  }
  const next = rovingTarget(
    event.key,
    pointOrder.indexOf(id),
    pointOrder.length,
  );
  if (next == null) return;
  event.preventDefault();
  const nextId = pointOrder[next];
  if (nextId === id) {
    // At an end, or the tooltip was dismissed: show this point's again.
    if (!tooltipVisible) showPointKeyboardHover(id);
    return;
  }
  pointEls.get(nextId)?.focus();
}

// One circle per placed point, in draw order (largest first). Runs when the
// points or the projection change, not per frame. A point keeps its circle
// across runs, and circles already in order are not moved, so equal props
// passed again (an inline object in the parent's template) leave the DOM
// and the keyboard focus alone.
function rebuildPointEls(resolved: ResolvedPoint[]) {
  const previous = new Map(pointEls);
  pointEls.clear();
  pointsById.clear();
  for (const placed of placedPoints) {
    const point = resolved[placed.index];
    let el = previous.get(point.id);
    if (!el) {
      el = document.createElementNS(SVG_NS, "circle");
      el.setAttribute("class", "choropleth-point");
      el.setAttribute("data-point-id", point.id);
      el.setAttribute("role", "img");
    }
    if (el.getAttribute("aria-label") !== point.label) {
      el.setAttribute("aria-label", point.label);
    }
    for (const [name, value] of Object.entries(pointStyleVars(point.style))) {
      if (value == null) el.style.removeProperty(name);
      else el.style.setProperty(name, value);
    }
    pointEls.set(point.id, el);
    pointsById.set(point.id, point);
  }
  pointOrder = resolved
    .map((point) => point.id)
    .filter((id) => pointEls.has(id));
  syncPointTabindex();

  const marks = pointMarksRef.value;
  const els = [...pointEls.values()];
  const inPlace =
    els.length === marks?.childElementCount &&
    els.every((el, index) => marks.children[index] === el);
  if (marks && !inPlace) {
    // Moving the focused circle drops its focus: hand it back.
    const active = document.activeElement;
    const refocusId =
      active && marks.contains(active) ? eventToPointId(active) : null;
    movingPointFocus = true;
    try {
      clearChildren(marks);
      for (const el of els) marks.appendChild(el);
      if (refocusId) pointEls.get(refocusId)?.focus({ preventScroll: true });
    } finally {
      movingPointFocus = false;
    }
  }

  const hovered =
    hoveredPointId == null ? undefined : pointsById.get(hoveredPointId);
  if (hovered) {
    syncPointStroke(hovered.id);
    if (tooltipVisible) {
      tooltipChildRef.value?.setData(pointTooltipData(hovered));
    }
  } else if (hoveredPointId != null) {
    clearPointHover();
    hideTooltip();
  }
}

// Place the points against the current zoom: positions apply the transform
// in JS and sizes divide by viewScale, as in the other overlay layers.
function renderPointLayer() {
  const labels = pointLabelsRef.value;
  const proj = mapProjection.value;
  const resolved = resolvedPoints.value;
  const vs = viewScale.value || 1;
  const shrink = overlayShrink(vs);
  const labelPx = Math.max(POINT_LABEL_MIN_PX, POINT_LABEL_PX * shrink);
  const { k, x, y } = overlayTransform();
  // Nothing is placed until the layer's groups and the projection exist.
  placedPoints =
    labels && proj
      ? layoutPoints(
          drawnPoints.value,
          (coord) => proj(coord),
          { k, x, y },
          {
            width: width.value,
            height: height.value,
            viewScale: vs,
            radiusPx: (index) => resolved[index].radiusPx * shrink,
            labelPx,
            gapPx: POINT_LABEL_GAP_PX,
          },
        )
      : [];
  // Styles and names are baked into the circles, and the placed set only
  // changes with the points or the projection.
  if (laidOutPoints !== resolved || laidOutProjection !== proj) {
    rebuildPointEls(resolved);
    laidOutPoints = resolved;
    laidOutProjection = proj;
  }
  if (!labels) return;

  const font = labelPx / vs;
  const halo = (POINT_LABEL_HALO_PX * (labelPx / POINT_LABEL_PX)) / vs;
  clearChildren(labels);
  const frag = document.createDocumentFragment();
  for (const placed of placedPoints) {
    const point = resolved[placed.index];
    const el = pointEls.get(point.id);
    if (!el) continue;
    el.setAttribute("cx", String(placed.x));
    el.setAttribute("cy", String(placed.y));
    el.setAttribute("r", String(placed.radius));
    el.setAttribute("stroke-width", String(pointStrokePx(point) / vs));
    if (!placed.label) continue;
    const text = document.createElementNS(SVG_NS, "text");
    text.setAttribute("x", String(placed.label.x));
    text.setAttribute("y", String(placed.label.y));
    text.setAttribute("text-anchor", placed.label.anchor);
    text.setAttribute("dominant-baseline", "central");
    text.setAttribute("font-size", String(font));
    text.setAttribute("stroke-width", String(halo));
    text.setAttribute("class", "choropleth-point-label");
    text.textContent = point.point.name ?? "";
    frag.appendChild(text);
  }
  labels.appendChild(frag);
}

// Theme styling for the layer, as CSS custom properties the circles read
// (a point's own or its category's style overrides them per circle).
function pointStyleVars(style: PointStyle) {
  return {
    "--choropleth-point-fill": style.fill,
    "--choropleth-point-fill-opacity":
      style.fillOpacity == null ? undefined : String(style.fillOpacity),
    "--choropleth-point-stroke": style.stroke,
  };
}

const themePointStyle = computed<PointStyle>(() => ({
  fill: props.theme?.pointFill,
  fillOpacity: props.theme?.pointFillOpacity,
  stroke: props.theme?.pointStroke,
  strokeWidth: props.theme?.pointStrokeWidth,
}));

const pointLayerStyle = computed(() => ({
  ...pointStyleVars(themePointStyle.value),
  "--choropleth-point-highlight": highlightInlineStroke.value,
}));

// ── Points in the legend ─────────────────────────────────────────────────
const LEGEND_DOT_RADIUS = 5;

/** A dot per point category, then one for `pointLabel`. */
const pointLegendItems = computed(() => {
  if (!hasPoints.value) return [];
  const entries: { label: string; style: PointStyle }[] = (
    props.pointCategories ?? []
  ).map((category) => ({
    label: category.label ?? category.value,
    style: category,
  }));
  if (props.pointLabel) entries.push({ label: props.pointLabel, style: {} });
  const theme = themePointStyle.value;
  return entries.map(({ label, style }) => ({
    label,
    style: pointStyleVars({
      fill: style.fill ?? theme.fill,
      fillOpacity: style.fillOpacity ?? theme.fillOpacity,
      stroke: style.stroke ?? theme.stroke,
    }),
    strokeWidth: style.strokeWidth ?? theme.strokeWidth ?? POINT_STROKE_PX,
  }));
});

/** The circles of a `pointSize` scale, at the size the map draws them. */
const pointSizeLegend = computed(() => {
  const size = props.pointSize;
  if (!hasPoints.value || typeof size !== "object" || size.legend === false) {
    return null;
  }
  const maxValue = size.maxValue ?? pointMaxValue.value;
  const values = size.legend ?? sizeLegendValues(maxValue);
  if (values.length === 0) return null;
  const shrink = overlayShrink(viewScale.value || 1);
  const strokeWidth = themePointStyle.value.strokeWidth ?? POINT_STROKE_PX;
  return {
    title: size.legendTitle,
    strokeWidth,
    items: values.map((value) => {
      const radius = pointRadiusPx(value, size, maxValue) * shrink;
      return {
        value,
        // Two significant digits below 1, where a fixed decimal reads "0".
        label:
          Math.abs(value) < 1
            ? String(Number(value.toPrecision(2)))
            : formatLegendValue(value),
        radius,
        // Room for the ring's own width around the circle.
        box: Math.ceil(2 * radius + strokeWidth),
      };
    }),
  };
});

// ─── Annotations (annotations) ───────────────────────────────────────────
// Drawn by the shared ChartAnnotations in a group scaled back to CSS px,
// so text, offsets and pointers keep the sizes they have on other charts.
// The group sits in the overlay svg, so both renderers and the exported
// image get it. Loaded on first use: a map without annotations doesn't
// carry their renderer.
const ChartAnnotations = defineAsyncComponent(
  () => import("../_shared/ChartAnnotations.vue"),
);
const ANNOTATION_FONT_PX = 13;
const ANNOTATION_MIN_FONT_PX = 9;

// The zoom the annotations were last placed against. Reactive, unlike the
// d3 transform, so ChartAnnotations re-projects when the frame updates it.
const annotationZoom = shallowRef<ZoomTransformLike>({ k: 1, x: 0, y: 0 });

const mapAnnotations = computed<ChartAnnotation[]>(() => {
  const shrink = overlayShrink(viewScale.value || 1);
  return (props.annotations ?? []).map(({ coordinates, ...rest }) => {
    const fontSize = rest.fontSize ?? ANNOTATION_FONT_PX;
    return {
      ...rest,
      x: coordinates[0],
      y: coordinates[1],
      fontSize: Math.max(
        Math.min(fontSize, ANNOTATION_MIN_FONT_PX),
        fontSize * shrink,
      ),
      offset: { x: rest.offset.x * shrink, y: rest.offset.y * shrink },
    };
  });
});

/** `[lng, lat]` to CSS px within the map's box, or null off the projection. */
function projectAnnotation(
  longitude: number,
  latitude: number,
): { x: number; y: number } | null {
  const p = mapProjection.value?.([longitude, latitude]);
  if (!p) return null;
  const t = annotationZoom.value;
  const vs = viewScale.value || 1;
  return { x: (t.k * p[0] + t.x) * vs, y: (t.k * p[1] + t.y) * vs };
}

function syncAnnotationZoom() {
  if (mapAnnotations.value.length === 0) return;
  const { k, x, y } = overlayTransform();
  annotationZoom.value = { k, x, y };
}

// Whether anything draws in the overlay svg above the map.
const hasOverlay = computed(
  () =>
    Boolean(usCities.value?.length) ||
    usStateLabels.value ||
    hasPoints.value ||
    mapAnnotations.value.length > 0,
);

// ── DC enlargement runtime (see the dcEffScale computed) ────────────────
// The base geometry stays unscaled everywhere (featuresGeo, projection fit,
// tooltips, labels, focus bounds); only DC's RENDERED path re-derives when
// the effective scale changes — one tiny path per zoom frame.
let dcApplied: { id: string; scale: number } | null = null;
let dcPickingStale = false;

// Scale DC's rings around its centroid in lon/lat: the projection is
// locally affine at DC's size, so this matches screen-space scaling.
function scaledDcGeometry(
  feat: ChoroplethFeature,
  s: number,
): ChoroplethFeature {
  const geom = feat.geometry;
  if (!geom || (geom.type !== "Polygon" && geom.type !== "MultiPolygon")) {
    return feat;
  }
  const [cx, cy] = geoCentroid(feat as GeoJSON.Feature);
  const scaleRing = (ring: number[][]): number[][] =>
    ring.map(([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s]);
  const coordinates =
    geom.type === "Polygon"
      ? geom.coordinates.map(scaleRing)
      : geom.coordinates.map((poly) => poly.map(scaleRing));
  return {
    ...feat,
    geometry: { type: geom.type, coordinates } as GeoJSON.Geometry,
  };
}

function rebuildDcPicking() {
  dcPickingStale = false;
  if (scene && pickingCanvas) {
    pickingCtx = buildPicking(scene, width.value, height.value, pickingCanvas);
  }
}

/** Write DC's rendered path at scale `s`; true when something was written. */
function writeDcPath(id: string, s: number): boolean {
  const feat = featuresById.value.get(id);
  if (!feat) return false;
  const d = pathGenerator.value(
    (s === 1 ? feat : scaledDcGeometry(feat as ChoroplethFeature, s)) as never,
  );
  if (!d) return false;
  if (isCanvas.value) {
    if (!scene) return false;
    const idx = scene.indexById.get(id);
    if (idx == null) return false;
    const p = new Path2D(d);
    scene.items[idx] = { ...scene.items[idx], path: p };
    scene.raisedStroke = p;
    markBaseDirty();
    requestRedraw();
    // Rebuilding the picking bitmap repaints every feature; hover is
    // suppressed during gestures anyway, so defer to the zoom-end handler.
    if (isZooming) dcPickingStale = true;
    else rebuildDcPicking();
    return true;
  }
  const p = pathsByFeatureId.get(id);
  if (!p) return false;
  p.setAttribute("d", d);
  hatchUnderlays.get(id)?.setAttribute("d", d);
  return true;
}

function applyDcScale() {
  const id = dcFeatureId.value;
  const s = dcEffScale.value;
  const target = id != null && s > 1 ? { id, scale: s } : null;
  // Restore a previously enlarged feature that is no longer targeted
  // (prop turned off, geoType switch re-resolving the id).
  if (dcApplied && (!target || target.id !== dcApplied.id)) {
    writeDcPath(dcApplied.id, 1);
    dcApplied = null;
  }
  if (!target) return;
  if (dcApplied && Math.abs(dcApplied.scale - target.scale) < 0.004) return;
  if (writeDcPath(target.id, target.scale)) dcApplied = target;
}

function rebuildPaths() {
  const baseG = baseGroupRef.value;
  const overlayG = overlayGroupRef.value;
  if (!baseG || !overlayG) return;
  // Only the base group is wiped — the overlay group stays in place so
  // applyFocus can repopulate it. Overlay path *elements* are dropped
  // from the tracking map so applyFocus rebuilds them against the new
  // base tree (their `d` attributes are derived from `pathGenerator`).
  // A rebuild under keyboard focus hands focus to the feature's new path.
  const active =
    typeof document === "undefined" ? null : document.activeElement;
  const refocusId =
    active && baseG.contains(active) ? eventToFeatureId(active) : null;
  while (baseG.firstChild) baseG.removeChild(baseG.firstChild);
  while (overlayG.firstChild) overlayG.removeChild(overlayG.firstChild);
  keyboardOrder = [];
  keyboardHoverId = null;
  pathsByFeatureId.clear();
  hatchUnderlays.clear();
  tooltipDataById.clear();
  bordersPathEl = null;
  countyBordersPathEl = null;
  hsaBordersPathEl = null;
  outlinePathEl = null;
  hoveredEl = null;
  // Old focused / overlay paths are about to be detached — drop refs so
  // applyFocus can re-resolve against the new path tree.
  focusedPathStyles.clear();
  overlayPathEls.clear();
  canvasHoveredId = null;
  canvasFocused.clear();
  canvasOverlays = [];

  const path = pathGenerator.value;
  const features = featuresGeo.value.features;
  // No features (e.g. geoType="hsas" before the HSA mapping arrives)
  // means the projection was fitted to an empty collection and yields NaN
  // coordinates — skip drawing entirely, including the state-borders mesh,
  // until real features arrive and re-trigger a rebuild.
  if (features.length === 0) {
    scene = null;
    pickingCtx = null;
    snapshotView = null;
    markBaseDirty();
    requestRedraw();
    return;
  }

  if (isCanvas.value) {
    // Canvas backend: no DOM per feature — build the scene + picking
    // bitmap, and keep the tooltip payload cache exactly as svg mode does.
    for (const feat of features) {
      const id = String(feat.id);
      tooltipDataById.set(id, {
        id,
        name: featureName(feat),
        value: valueFor(id),
        feature: feat as ChoroplethFeature,
      });
    }
    const borders = stateBordersPath.value;
    scene = buildScene(
      features as Array<{ id?: string | number | null }>,
      path as (feature: never) => string | null,
      colorFor,
      borders ? path(borders) : null,
      dcFeatureId.value,
      alternateStrokeFor,
      highlightFor,
      sceneHatchFor,
    );
    syncCountyBordersPath();
    syncHsaBordersPath();
    syncOutlinePath();
    if (!pickingCanvas && typeof document !== "undefined") {
      pickingCanvas = document.createElement("canvas");
    }
    pickingCtx = pickingCanvas
      ? buildPicking(scene, width.value, height.value, pickingCanvas)
      : null;
    markBaseDirty();
    markPainted();
    requestRedraw();
    // The fresh scene is at base size; re-apply the current enlargement.
    dcApplied = null;
    applyDcScale();
    return;
  }

  const wantsTitleFallback = usesNativeTitles.value;

  // Single DocumentFragment append → one layout flush for the whole batch.
  // Feature paths carry no stroke-width of their own — they inherit the
  // compensated group-level width from applyStrokeScale.
  const frag = document.createDocumentFragment();
  for (const feat of features) {
    const id = String(feat.id);
    const name = featureName(feat);
    const value = valueFor(id);
    const label = titleText(id, name, value);
    const p = makePath(path(feat));
    p.setAttribute("class", "state-path");
    p.setAttribute("data-feat-id", id);
    p.setAttribute("stroke", strokeFor(id));
    // Every feature is named for assistive tech regardless of tooltip
    // config — aria-label never triggers the browser's native tooltip, so
    // it can't double up with the interactive HTML tooltip. The <title>
    // (which IS a native tooltip) is only added when no interactive
    // tooltip would fight it.
    p.setAttribute("role", "img");
    p.setAttribute("aria-label", label);
    if (wantsTitleFallback) {
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = label;
      p.appendChild(title);
    }
    frag.appendChild(p);
    paintFill(id, p);
    pathsByFeatureId.set(id, p);
    tooltipDataById.set(id, {
      id,
      name,
      value,
      feature: feat as ChoroplethFeature,
    });
  }
  dropUnusedHatchPatterns();

  // State-borders overlay (counties / hsas mode).
  const borders = stateBordersPath.value;
  if (borders) {
    const b = makePath(path(borders));
    b.setAttribute("fill", "none");
    b.setAttribute("stroke", resolvedTheme.value.borders);
    b.setAttribute("stroke-linejoin", "round");
    b.setAttribute("pointer-events", "none");
    b.setAttribute("class", "choropleth-state-borders");
    frag.appendChild(b);
    bordersPathEl = b;
  }
  baseG.appendChild(frag);
  const names = new Intl.Collator(undefined, { numeric: true });
  keyboardOrder = Array.from(tooltipDataById.values())
    .sort((a, b) => names.compare(a.name, b.name))
    .map((entry) => entry.id);
  syncRovingTabindex();
  if (refocusId) {
    // Focus only: the rebuild cleared the hover, and stays quiet.
    movingFocus = true;
    try {
      pathsByFeatureId.get(refocusId)?.focus({ preventScroll: true });
    } finally {
      movingFocus = false;
    }
  }
  syncCountyBordersPath();
  syncHsaBordersPath();
  syncOutlinePath();
  applyStrokeScale();
  markPainted();
  // The fresh path tree is at base size; re-apply the current enlargement.
  dcApplied = null;
  applyDcScale();
}

function syncMeshPath(opts: {
  mesh: GeoPermissibleObjects | null;
  sceneKey: "countyBorders" | "hsaBorders" | "exterior";
  className: string;
  stroke: string | undefined;
  getEl: () => SVGPathElement | null;
  setEl: (el: SVGPathElement | null) => void;
  before: () => ChildNode | null;
  afterUpdate?: () => void;
}) {
  const mesh = featuresGeo.value.features.length ? opts.mesh : null;
  const d = mesh ? pathGenerator.value(mesh) : null;
  if (isCanvas.value) {
    if (!scene) return;
    scene[opts.sceneKey] = d ? new Path2D(d) : null;
    markBaseDirty();
    requestRedraw();
    return;
  }
  const baseG = baseGroupRef.value;
  if (!baseG) return;
  let el = opts.getEl();
  if (!d) {
    el?.remove();
    opts.setEl(null);
    return;
  }
  if (!el) {
    el = document.createElementNS(SVG_NS, "path") as SVGPathElement;
    el.setAttribute("fill", "none");
    el.setAttribute("stroke-linejoin", "round");
    el.setAttribute("pointer-events", "none");
    el.setAttribute("class", opts.className);
    baseG.insertBefore(el, opts.before());
    opts.setEl(el);
  }
  el.setAttribute("d", d);
  el.setAttribute("stroke", opts.stroke!);
  opts.afterUpdate?.();
  applyStrokeScale();
}

function syncCountyBordersPath() {
  syncMeshPath({
    mesh: countyBordersMesh.value,
    sceneKey: "countyBorders",
    className: "choropleth-county-borders",
    stroke: resolvedTheme.value.countyBorders,
    getEl: () => countyBordersPathEl,
    setEl: (el) => (countyBordersPathEl = el),
    before: () => hsaBordersPathEl ?? bordersPathEl ?? outlinePathEl ?? null,
    afterUpdate: syncCountyBordersVisibility,
  });
}

function syncHsaBordersPath() {
  syncMeshPath({
    mesh: hsaBordersMesh.value,
    sceneKey: "hsaBorders",
    className: "choropleth-hsa-borders",
    stroke: resolvedTheme.value.hsaBorders,
    getEl: () => hsaBordersPathEl,
    setEl: (el) => (hsaBordersPathEl = el),
    before: () => bordersPathEl ?? outlinePathEl ?? null,
  });
}

// LOD toggle for the county-borders mesh, cheap enough for the zoom-frame
// threshold crossing: SVG hides the existing path, canvas re-renders (the
// draw state reads the gate live).
function syncCountyBordersVisibility() {
  if (isCanvas.value) {
    markBaseDirty();
    requestRedraw();
    return;
  }
  if (!countyBordersPathEl) return;
  if (countyBordersZoomVisible.value) {
    countyBordersPathEl.removeAttribute("display");
  } else {
    countyBordersPathEl.setAttribute("display", "none");
  }
}

function syncOutlinePath() {
  syncMeshPath({
    mesh: outlineMesh.value,
    sceneKey: "exterior",
    className: "choropleth-outline",
    stroke: resolvedTheme.value.outline,
    getEl: () => outlinePathEl,
    setEl: (el) => (outlinePathEl = el),
    before: () => null,
  });
}

// Inputs of each imperative repaint, and the values the tree was last
// painted from. `rebuildPaths` paints all three from scratch, so it marks
// them satisfied — otherwise the watchers below would repaint everything a
// second time in the same flush.
const fillDeps = () =>
  [
    dataMap.value,
    props.colorScale,
    props.dataGeoType,
    resolvedScalePaints.value,
    resolvedTheme.value.fill,
    hatchByDataId.value,
    stopHatchKey.value,
    props.hatchStyle?.color,
    // The accessible names carry the label.
    props.hatchLabel,
  ] as const;
const strokeDeps = () =>
  [
    resolvedTheme.value.stroke,
    resolvedTheme.value.borders,
    effectiveStrokeWidth.value,
    effectiveBordersWidth.value,
    effectiveCountyBordersWidth.value,
    effectiveHsaBordersWidth.value,
    effectiveOutlineWidth.value,
  ] as const;
const highlightDeps = () => [resolvedTheme.value.highlight] as const;
const outlineDeps = () =>
  [outlineMesh.value, resolvedTheme.value.outline] as const;
const countyBordersDeps = () =>
  [countyBordersMesh.value, resolvedTheme.value.countyBorders] as const;
const hsaBordersDeps = () =>
  [hsaBordersMesh.value, resolvedTheme.value.hsaBorders] as const;

let paintedFillDeps: readonly unknown[] | null = null;
let paintedStrokeDeps: readonly unknown[] | null = null;
let paintedHighlightDeps: readonly unknown[] | null = null;
let paintedOutlineDeps: readonly unknown[] | null = null;
let paintedCountyBordersDeps: readonly unknown[] | null = null;
let paintedHsaBordersDeps: readonly unknown[] | null = null;

const samePaint = (a: readonly unknown[], b: readonly unknown[] | null) =>
  b !== null && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

function markPainted() {
  paintedFillDeps = fillDeps();
  paintedStrokeDeps = strokeDeps();
  paintedHighlightDeps = highlightDeps();
  paintedOutlineDeps = outlineDeps();
  paintedCountyBordersDeps = countyBordersDeps();
  paintedHsaBordersDeps = hsaBordersDeps();
}

function updateFills() {
  if (isCanvas.value) {
    if (scene) {
      for (const item of scene.items) item.fill = colorFor(item.id);
      syncFeatureStyles(scene, alternateStrokeFor, highlightFor, sceneHatchFor);
    }
    for (const [id, entry] of tooltipDataById) entry.value = valueFor(id);
    markBaseDirty();
    requestRedraw();
    return;
  }
  for (const [id, p] of pathsByFeatureId) {
    const value = valueFor(id);
    const entry = tooltipDataById.get(id);
    paintFill(id, p);
    if (p !== hoveredEl && !focusedPathStyles.has(p)) {
      p.setAttribute("stroke", strokeFor(id));
    }
    // Refresh cached tooltip payload so a later hover (and the per-feature
    // accessible name below) reflects the new value.
    if (entry) {
      entry.value = value;
      const label = titleText(id, entry.name, value);
      p.setAttribute("aria-label", label);
      // First child is the <title> appended in rebuildPaths when no
      // interactive tooltip is configured.
      const title = p.firstElementChild;
      if (title) title.textContent = label;
    }
  }
  dropUnusedHatchPatterns();
  refreshHighlights();
}

function updateStrokes() {
  if (isCanvas.value) {
    // Stroke params are read at render time; the base strokes change, so the
    // cache is stale.
    if (scene) {
      syncFeatureStyles(scene, alternateStrokeFor, highlightFor, sceneHatchFor);
    }
    markBaseDirty();
    requestRedraw();
    return;
  }
  for (const p of pathsByFeatureId.values()) {
    if (p === hoveredEl || focusedPathStyles.has(p)) continue;
    restoreDefaultStroke(p);
  }
  refreshHighlights();
  if (bordersPathEl) {
    bordersPathEl.setAttribute("stroke", resolvedTheme.value.borders);
  }
  // Group-level widths track the effective theme widths.
  applyStrokeScale();
}

// Re-apply highlight styling so a theme change restyles hovered/focused
// paths too (their stroke may come from theme.highlight). Split out of
// updateStrokes because `highlight` only ever affects these few paths —
// running the bulk restore loop for it would rewrite every feature's
// stroke to the value it already has.
function refreshHighlights() {
  if (isCanvas.value) {
    // Highlights are draw state, repainted from the theme each frame.
    markBaseDirty();
    requestRedraw();
    return;
  }
  for (const [p, item] of focusedPathStyles) applyHighlightStroke(p, item);
  if (hoveredEl && !focusedPathStyles.has(hoveredEl)) {
    applyHighlightStroke(hoveredEl);
  }
}

function menuFilename() {
  return typeof props.menu === "string" ? props.menu : "choropleth";
}

const legendVisible = computed(
  () =>
    props.legend &&
    legendShown.value &&
    (isCategorical.value ||
      isThreshold.value ||
      props.data ||
      pointLegendItems.value.length > 0 ||
      pointSizeLegend.value),
);

const sortedThresholdStops = computed(() =>
  (props.colorScale as ThresholdStop[]).slice().sort((a, b) => a.min - b.min),
);

// Linear-gradient CSS for the continuous legend bar, sampled from the
// resolved color scale.
const gradientCss = computed(() => {
  const steps = 10;
  const stops: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    stops.push(`${interpolateColor(t)} ${(t * 100).toFixed(0)}%`);
  }
  return `linear-gradient(to right, ${stops.join(", ")})`;
});

// Compact formatter so legend ticks for large ranges (e.g. populations in
// the millions) don't render wide enough to collide with each other.
const compactTickFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function formatLegendValue(v: number): string {
  if (Math.abs(v) >= 1000) return compactTickFormat.format(v);
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(1).replace(/\.0$/, "");
}

const continuousTicks = computed(() => {
  const { min, max } = extent.value;
  const range = max - min;
  const count = 3;
  const ticks: { value: string; pct: number }[] = [];
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const v = min + range * t;
    ticks.push({ value: formatLegendValue(v), pct: t * 100 });
  }
  return ticks;
});

interface LegendItem {
  key: string;
  color: string;
  label: string;
  /** Hatch line color, for a hatched swatch. */
  hatch?: string;
}

// Hatch line color over a legend swatch, picked against the stop's resolved
// color: a raw `var()` or `light-dark()` has no luminance to read.
const swatchHatch = (hatched: boolean | undefined, resolvedColor: string) =>
  hatched ? hatchColorOver(resolvedColor) : undefined;

const discreteLegendItems = computed(() => {
  const items: LegendItem[] = [];
  if (isCategorical.value) {
    for (const stop of props.colorScale as CategoricalStop[]) {
      const resolved = categoricalByValue.value?.get(stop.value);
      items.push({
        key: stop.value,
        color: stop.color,
        label: stop.value,
        hatch: swatchHatch(stop.hatch, resolved?.color ?? stop.color),
      });
    }
  } else if (isThreshold.value) {
    const descending = thresholdStopsDesc.value ?? [];
    for (const stop of sortedThresholdStops.value) {
      const resolved = resolvedStopStyle(stop, descending.indexOf(stop));
      items.push({
        key: String(stop.min),
        color: stop.color,
        label: stop.label ?? String(stop.min),
        hatch: swatchHatch(stop.hatch, resolved.color),
      });
    }
  }
  return items;
});

// The legend entry for hatched `data` rows, on the base fill.
const hatchLegendItem = computed<LegendItem | null>(() => {
  if (!props.hatchLabel) return null;
  const fill = resolvedTheme.value.fill;
  return {
    key: "hatch",
    color: fill,
    label: props.hatchLabel,
    hatch: hatchColorOver(fill),
  };
});

// Hatch lines across a legend swatch, drawn tighter than on the map so a
// swatch this small still shows a few of them.
const LEGEND_SWATCH_SIZE = 12;
const legendHatch = computed(() => {
  const { spacing, width, angle } = hatchLayout.value;
  const edge = LEGEND_SWATCH_SIZE;
  return {
    d: hatchPath(
      { x0: 0, y0: 0, x1: edge, y1: edge },
      Math.min(spacing, 4),
      angle,
    ),
    width: Math.min(width, 1.5),
  };
});

// `showTitle` and `showLegend` can keep either off the chart on the page.
const partVisibility = useChartPartVisibility();
const titleShown = partVisibility.shown(() => props.showTitle);
const legendShown = partVisibility.shown(() => props.showLegend);
const shownTitle = computed(() => (titleShown.value ? props.title : undefined));
// The subtitle goes where the title goes unless it is given its own mode.
const subtitleShown = partVisibility.shown(
  () => props.showSubtitle ?? props.showTitle,
);
const noteShown = partVisibility.shown(() => props.showNote);
const shownSubtitle = computed(() =>
  subtitleShown.value ? props.subtitle : undefined,
);
const shownNote = computed(() => (noteShown.value ? props.note : undefined));

useFacetGuest({ hasMenu: () => !!props.menu, isOneSvg: false });
const fullscreen = useChartFullscreen({
  target: () => props.fullscreenTarget,
  requested: () => props.fullscreen,
  onChange: (expanded) => {
    partVisibility.expanded.value = expanded;
    emit("update:fullscreen", expanded);
  },
  label: "Expanded map",
  skipEscape: (event) => tooltipEscapes.has(event),
  // The size fields come with the menu: see ChartMenu's toolbar.
  sizable: () => Boolean(props.menu) && menuItems.value.length > 0,
});

const { announcement: menuAnnouncement, copy: copyToClipboard } =
  useCopyFeedback();

// A saved or copied image carries what the page draws around the svg: the
// overlay layers, the title, subtitle and legend, and the note.
function composeExport(clone: SVGSVGElement, live: SVGSVGElement) {
  const stops: string[] = [];
  for (let step = 0; step <= 10; step++)
    stops.push(interpolateColor(step / 10));
  const part = (selector: string) =>
    containerRef.value?.querySelector<HTMLElement>(selector) ?? null;
  renameHatchPatterns(clone);
  composeMapExport(clone, live, {
    overlay: cityOverlayRef.value,
    header: headerRef.value,
    footer: part(".choropleth-note"),
    gradientStops: stops,
  });
}

const menuItems = computed<ChartMenuItem[]>(() => {
  const show = menuItemFilter(props.menuItems);
  const items: ChartMenuItem[] = [];
  // Expanded, the toolbar's close button is the way back.
  if (show("fullscreen") && !fullscreen.isFullscreen.value) {
    items.push(fullscreen.menuItem.value);
  }
  items.push(
    ...exportMenuItems({
      filename: menuFilename(),
      subject: "Map",
      show,
      copy: copyToClipboard,
      svg: () => svgRef.value,
      exportOptions: () => ({ compose: composeExport }),
      prepare: partVisibility.showForExport,
      canvas: isCanvas.value ? () => canvasRef.value : undefined,
    }),
  );
  return items;
});

// ─── Reactive triggers for the imperative SVG tree ───────────────────────
// Registered last so the eagerly-evaluated source getters can read every
// computed defined above without hitting a TDZ.

// Geometry / projection / tooltip-mode → full rebuild. `featuresGeo` is
// watched explicitly because in single-state mode the projection is pinned
// to the static state outline, so an async change to the feature set (e.g.
// the HSA mapping arriving) wouldn't otherwise change `pathGenerator`.
watch(
  () => [featuresGeo.value, pathGenerator.value, usesNativeTitles.value],
  () => rebuildPaths(),
);
watch(
  () => props.keyboard,
  () => {
    syncRovingTabindex();
    syncPointTabindex();
  },
);
// The tooltip child mounts with the first thing that needs it, which can be
// after the map: its size observer attaches then.
watch(
  () => hasInteractiveTooltip.value || pointTooltipEnabled.value,
  () => attachTooltipObserver(),
  { flush: "post" },
);

// Runtime `renderer` flip → redo the backend-dependent mount work against
// the new backend. `flush: "post"` so the v-if `<canvas>` has been
// added/removed before we touch it. Everything else (zoom behavior, touch
// taps, resize observer, city overlay) is backend-independent.
watch(
  isCanvas,
  (canvasNow) => {
    // The old backend's hover state lives on elements / draw state about
    // to be discarded — drop it before rebuilding.
    if (hoveredEl || canvasHoveredId) emit("stateHover", null);
    hoveredEl = null;
    canvasHoveredId = null;
    clearPointHover();
    hideTooltip();
    teardownPointerInteraction();
    setupPointerInteraction();
    rebuildPaths();
    applyFocus();
    if (canvasNow) {
      armDprListener();
      // The svg box didn't change, so the resize observer won't fire —
      // size and pin the fresh canvas from the current box ourselves
      // (a new <canvas> otherwise keeps its intrinsic 300×150 store).
      const rect = svgRef.value?.getBoundingClientRect();
      if (rect?.width) resizeCanvasSurface(rect.width, rect.height);
      return;
    }
    dprQuery?.removeEventListener("change", onDprChange);
    dprQuery = null;
    // Canvas mode draws the zoom itself and never writes the transform
    // into the svg group — sync it so a zoomed view carries over.
    if (svgRef.value && mapGroupRef.value) {
      mapGroupRef.value.setAttribute(
        "transform",
        String(zoomTransform(svgRef.value)),
      );
    }
    // Release canvas-only buffers; a flip back rebuilds them.
    scene = null;
    pickingCanvas = null;
    pickingCtx = null;
    snapshotCanvas = null;
    snapshotView = null;
  },
  { flush: "post" },
);

// Each repaint below costs one DOM write per feature (~3k on a county
// map), so they run only when a watched value actually moved. Two things
// would otherwise trigger them for nothing: `watch` on an array getter
// re-runs whenever any dependency invalidates, even if every element is
// identical, and `resolvedTheme` invalidates as a whole when any single
// channel changes — so a `theme.highlight` tweak, which only restyles the
// hovered path, repainted every fill and stroke on the map.
//
// Data or scale → repaint fills (and refresh fallback <title>s). Reading
// `props.dataGeoType` directly so a change to the parent-mapping mode
// re-evaluates every county's color even when `dataMap` itself
// (data-id keyed) is unchanged. `resolvedScalePaints` and the theme's
// base fill make a page theme flip repaint both backends.
watch(fillDeps, (deps) => {
  if (samePaint(deps, paintedFillDeps)) return;
  paintedFillDeps = deps;
  updateFills();
});

// Stroke styling → refresh stroke attrs.
watch(strokeDeps, (deps) => {
  if (samePaint(deps, paintedStrokeDeps)) return;
  paintedStrokeDeps = deps;
  updateStrokes();
});

// Hatch line layout → restyle the patterns, or repaint the canvas. Watched
// by value: an inline `hatch-style` literal is a new object on every render.
watch(
  () => Object.values(hatchLayout.value).join(),
  () => {
    syncHatchPatterns();
    markBaseDirty();
    requestRedraw();
  },
);

// Highlight color → restyle only the hovered / focused paths.
watch(highlightDeps, (deps) => {
  if (samePaint(deps, paintedHighlightDeps)) return;
  paintedHighlightDeps = deps;
  refreshHighlights();
});

// Exterior outline → create/update/remove its path (or canvas scene state).
// Also fires when the projection refits, re-deriving the `d`.
watch(outlineDeps, (deps) => {
  if (samePaint(deps, paintedOutlineDeps)) return;
  paintedOutlineDeps = deps;
  syncOutlinePath();
});

// County-borders mesh or color → create/update/remove its path (or canvas
// scene state). Also fires when the HSA mapping arrives on HSA maps.
watch(countyBordersDeps, (deps) => {
  if (samePaint(deps, paintedCountyBordersDeps)) return;
  paintedCountyBordersDeps = deps;
  syncCountyBordersPath();
});

// HSA-borders mesh or color → same lifecycle as the county mesh above.
watch(hsaBordersDeps, (deps) => {
  if (samePaint(deps, paintedHsaBordersDeps)) return;
  paintedHsaBordersDeps = deps;
  syncHsaBordersPath();
});

// County-borders LOD threshold crossing → cheap show/hide, no `d` rebuild.
watch(countyBordersZoomVisible, () => syncCountyBordersVisibility());

// Focus or projection changed → re-apply the focus transform imperatively.
// `flush: "post"` so any pending path rebuild from the watcher above has
// already run; we still use the GeoJSON pathGenerator directly so the SVG
// path tree isn't actually required, but keeping the order avoids stacking
// two zoom transforms in the same tick. `hsaTables` is included so a
// cross-geoType focus on an hsa item re-applies once the mapping arrives
// (the base pathGenerator doesn't depend on hsa data).
watch(
  () => [normalizedFocus.value, pathGenerator.value, hsaTables.value],
  () => applyFocus(),
  { flush: "post" },
);

// Overlay layers (cities, state labels, points, annotations) → re-place
// through the shared rAF frame. Fires on data change, projection refit (state/geoType/tightFit),
// and container resize (viewScale). `flush: "post"` so the v-if overlay
// exists before we paint into it. One watcher: the frame renders both
// layers regardless of which dep fired.
watch(
  () => [
    usCities.value,
    mapProjection.value,
    viewScale.value,
    props.citiesMinZoom,
    props.zoom,
    // Halo width is written as an attribute inside renderCityLayer, so a
    // theme change needs a re-render (colors/opacity are style-bound).
    props.theme?.markerHaloWidth,
    // Points: the resolved list covers data, size scale, categories and
    // the accessible names.
    resolvedPoints.value,
    props.theme?.pointStrokeWidth,
    // Annotations place themselves, but against the zoom this frame syncs.
    mapAnnotations.value.length > 0,
    hasOverlay.value,
    // Title/legend form an in-flow header above the map; toggling it moves the
    // map svg, so re-pin the overlay to match.
    shownTitle.value,
    shownSubtitle.value,
    legendVisible.value,
    props.legendTitle,
    // State-label deps, active only while the prop is on so a cities-only
    // map doesn't re-render its overlay on every data tick: geometry covers
    // projection refits + single-state scoping, and the fill deps (data,
    // scale, resolved theme) recolor the contrast-picked inside labels.
    stateLabelGeometry.value,
    ...(usStateLabels.value
      ? [props.data, props.dataGeoType, props.colorScale, resolvedTheme.value]
      : []),
  ],
  () => scheduleOverlayLayout(),
  { flush: "post" },
);

// DC's enlargement follows the zoom level; geometry/backend changes are
// covered by rebuildPaths re-applying at its end.
watch(
  () => dcEffScale.value,
  () => applyDcScale(),
  { flush: "post" },
);

// Exiting the expanded touch view (✕, Escape) returns to the static inline
// map at full extent — the inline map has no pan gestures, so a preserved
// transform would strand the user off-center. Any toggle also drops the
// tooltip: the presentation mode (float vs sheet) may change with it.
watch(
  () => fullscreen.isFullscreen.value,
  (expanded) => {
    hideTooltip();
    if (expanded || !isTouchDevice()) return;
    if (!svgRef.value || !zoomBehavior) return;
    const svg = select(svgRef.value);
    svg.interrupt();
    zoomBehavior.transform(svg, zoomIdentity);
  },
);

// Expanded at a set size, a window resize re-centers the map: its box moves
// without resizing, which the svg's ResizeObserver does not report.
watch(
  () => fullscreen.fullscreenStyle.value?.padding,
  () => {
    pinToSvgBox(canvasRef.value);
    if (hasOverlay.value) scheduleOverlayLayout();
  },
  { flush: "post" },
);
</script>

<template>
  <ChartFullscreenHost v-bind="fullscreen.host.value">
    <div
      ref="containerRef"
      v-bind="$attrs"
      :class="[
        'chart-wrapper',
        'choropleth-wrapper',
        {
          pannable: isPannable,
          'is-fullscreen': fullscreen.isFullscreen.value,
          'is-export-sized': fullscreen.exportSize.value !== null,
          'is-geometry-pending': hsaGeometryPending,
          'has-zoom-controls': showZoomControls,
        },
      ]"
      :style="fullscreen.fullscreenStyle.value"
      :role="chartRole || undefined"
      :aria-label="chartAriaLabel || undefined"
      :aria-busy="hsaGeometryPending ? 'true' : undefined"
    >
      <!-- Rendered while expanded even with `menu` off, with nothing but
      the ✕ close button: the way back from the tap-to-expand view. -->
      <ChartMenu
        v-if="menu || fullscreen.isFullscreen.value"
        :items="menu ? menuItems : []"
        :is-fullscreen="fullscreen.isFullscreen.value"
        :status="menuAnnouncement"
        :style="menuStyle({ menuCenter }, fullscreen.isFullscreen.value)"
        @close="fullscreen.exit"
      >
        <template #toolbar>
          <ChartSizeControls :size="svgBoxSize" />
        </template>
      </ChartMenu>
      <div class="chart-sr-only" aria-live="polite">
        {{
          menuAnnouncement ||
          (fullscreen.isFullscreen.value ? "Map expanded to fill window" : "")
        }}
      </div>
      <!--
      Title + legend live as an HTML overlay on top of the SVG so they keep
      their intrinsic px sizes regardless of how the browser scales the
      viewBox to fit the container.
    -->
      <div
        v-if="shownTitle || shownSubtitle || legendVisible"
        ref="headerRef"
        class="choropleth-header"
      >
        <div
          v-if="shownTitle"
          class="choropleth-title"
          :style="titleInlineStyle"
        >
          {{ shownTitle }}
        </div>
        <div
          v-if="shownSubtitle"
          class="choropleth-subtitle"
          :style="subtitleInlineStyle"
        >
          {{ shownSubtitle }}
        </div>
        <div
          v-if="legendVisible"
          class="choropleth-legend"
          :style="legendInlineStyle"
        >
          <span v-if="legendTitle" class="choropleth-legend-title">
            {{ legendTitle }}
          </span>
          <div
            v-if="!isCategorical && !isThreshold && data"
            class="choropleth-legend-continuous"
          >
            <div
              class="choropleth-legend-gradient"
              :style="{ background: gradientCss }"
            />
            <div class="choropleth-legend-ticks">
              <span
                v-for="tick in continuousTicks"
                :key="tick.value"
                :style="{ left: tick.pct + '%' }"
              >
                {{ tick.value }}
              </span>
            </div>
          </div>
          <span
            v-for="item in hatchLegendItem
              ? [...discreteLegendItems, hatchLegendItem]
              : discreteLegendItems"
            :key="item.key"
            class="choropleth-legend-item"
          >
            <span
              class="choropleth-legend-swatch"
              :style="{ background: item.color }"
            >
              <svg
                v-if="item.hatch"
                :viewBox="`0 0 ${LEGEND_SWATCH_SIZE} ${LEGEND_SWATCH_SIZE}`"
                aria-hidden="true"
              >
                <path
                  :d="legendHatch.d"
                  :stroke="item.hatch"
                  :stroke-width="legendHatch.width"
                />
              </svg>
            </span>
            {{ item.label }}
          </span>
          <span
            v-for="item in pointLegendItems"
            :key="item.label"
            class="choropleth-legend-item"
          >
            <svg
              class="choropleth-legend-symbol"
              :width="2 * LEGEND_DOT_RADIUS + 2"
              :height="2 * LEGEND_DOT_RADIUS + 2"
              aria-hidden="true"
            >
              <circle
                class="choropleth-legend-point"
                :cx="LEGEND_DOT_RADIUS + 1"
                :cy="LEGEND_DOT_RADIUS + 1"
                :r="LEGEND_DOT_RADIUS"
                :stroke-width="item.strokeWidth"
                :style="item.style"
              />
            </svg>
            {{ item.label }}
          </span>
          <span v-if="pointSizeLegend" class="choropleth-legend-sizes">
            <span v-if="pointSizeLegend.title" class="choropleth-legend-title">
              {{ pointSizeLegend.title }}
            </span>
            <span
              v-for="item in pointSizeLegend.items"
              :key="item.value"
              class="choropleth-legend-item"
            >
              <svg
                class="choropleth-legend-symbol"
                :width="item.box"
                :height="item.box"
                aria-hidden="true"
              >
                <circle
                  class="choropleth-legend-size"
                  :cx="item.box / 2"
                  :cy="item.box / 2"
                  :r="item.radius"
                  :stroke-width="pointSizeLegend.strokeWidth"
                />
              </svg>
              {{ item.label }}
            </span>
          </span>
        </div>
      </div>
      <ChoroplethControls
        v-if="$slots.controls"
        :position="controlsPosition"
        :header="headerRef"
        :title-line-height="
          chartDefaults.titleStyle.value?.lineHeight ?? TITLE_LINE_HEIGHT
        "
        :has-menu="!!menu && menuItems.length > 0"
        :has-zoom-controls="showZoomControls"
        :is-fullscreen="fullscreen.isFullscreen.value"
        @menu-center="menuCenter = $event"
      >
        <slot name="controls" />
      </ChoroplethControls>
      <div v-if="showZoomHint" class="choropleth-zoom-hint">
        {{ zoomHintText }}
      </div>
      <!-- Canvas backend paints here; the (empty) svg after it stays the
      interaction/zoom surface. pointer-events: none lets every event fall
      through to the svg even though the positioned canvas paints above
      the transparent svg. Position/size are pinned to the svg box by the
      resize observer. -->
      <canvas
        v-if="isCanvas"
        ref="canvasRef"
        class="choropleth-canvas"
        aria-hidden="true"
      />
      <svg
        ref="svgRef"
        :viewBox="`0 0 ${width} ${height}`"
        preserveAspectRatio="xMidYMid meet"
        :style="svgStyle"
      >
        <!--
        Path elements are created imperatively in `rebuildPaths()`; Vue never
        diffs the per-feature subtree so reactive state changes don't walk
        thousands of vnodes. `mapGroupRef` carries the zoom transform;
        `baseGroupRef` holds feature paths + the state-borders mesh and is
        the event-delegation target; `overlayGroupRef` is the always-on-top
        focus-overlay layer (separate group so hover-raised base paths
        can't cover an overlay).
      -->
        <!-- Background wash (theme.background). Outside the zoomed group so
        it always covers the viewport; canvas mode paints it in drawBase. -->
        <rect
          v-if="!isCanvas && resolvedTheme.background"
          class="choropleth-map-background"
          :width="width"
          :height="height"
          :fill="resolvedTheme.background"
          pointer-events="none"
        />
        <defs ref="hatchDefsRef" />
        <g ref="mapGroupRef">
          <g ref="baseGroupRef" />
          <g ref="overlayGroupRef" />
        </g>
      </svg>
      <!--
      City markers overlay in its OWN svg, layered above the interaction svg —
      and, crucially, above the canvas backend, which paints over the (empty)
      interaction svg (see the canvas comment above). Same viewBox + meet as the
      interaction svg and pinned to the same box (position: absolute; inset 0),
      so canonical coordinates map identically; renderCityLayer() applies the
      zoom transform per-point in JS, keeping it aligned with both the svg-mode
      map (mapGroupRef transform) and the canvas-mode map (canvas draws the
      zoom). pointer-events: none lets hover/click fall through to the map.
      -->
      <svg
        v-if="hasOverlay"
        ref="cityOverlayRef"
        class="choropleth-city-overlay"
        :aria-hidden="
          hasPoints || mapAnnotations.length > 0 ? undefined : 'true'
        "
        :viewBox="`0 0 ${width} ${height}`"
        preserveAspectRatio="xMidYMid meet"
      >
        <!-- Delegated hover/click for the label hit rects (the only children
        that opt into pointer events); one listener set instead of four per
        rect per frame. -->
        <g
          ref="stateLabelLayerRef"
          class="choropleth-state-labels"
          aria-hidden="true"
          @mouseover="onLabelHitOver"
          @mousemove="onLabelHitMove"
          @mouseout="onLabelHitOut"
          @click="onLabelHitClick"
        />
        <!-- Points sit under the city markers, whose dots are small. The
        circles carry the accessible names; the labels repeat them. -->
        <g v-if="hasPoints" class="choropleth-points" :style="pointLayerStyle">
          <g
            ref="pointMarksRef"
            @focusin="onPointFocusIn"
            @focusout="onPointFocusOut"
            @keydown="onPointKeydown"
          />
          <g ref="pointLabelsRef" aria-hidden="true" />
        </g>
        <g
          ref="cityLayerRef"
          class="choropleth-cities"
          :style="cityLayerStyle"
          aria-hidden="true"
        />
        <!-- Scaled back to CSS px (the overlay's viewBox is canonical). -->
        <g
          v-if="mapAnnotations.length > 0"
          class="choropleth-annotations"
          :transform="`scale(${1 / (viewScale || 1)})`"
        >
          <ChartAnnotations
            :annotations="mapAnnotations"
            :project="projectAnnotation"
          />
        </g>
      </svg>
      <div v-if="shownNote" class="choropleth-note" :style="noteInlineStyle">
        {{ shownNote }}
      </div>
      <ChartZoomControls
        v-if="showZoomControls"
        :can-zoom-in="scaleK < maxScale"
        :can-zoom-out="scaleK > 1"
        :can-reset="isZoomed"
        :is-fullscreen="fullscreen.isFullscreen.value"
        @zoom-in="zoomBy(ZOOM_STEP)"
        @zoom-out="zoomBy(1 / ZOOM_STEP)"
        @reset="resetZoom"
      />
      <ChoroplethTooltip
        v-if="hasInteractiveTooltip || pointTooltipEnabled"
        ref="tooltipChildRef"
        :mode="tooltipMode"
      >
        <template #default="raw">
          <slot
            v-if="raw.point"
            name="point-tooltip"
            v-bind="narrowPointSlotProps(raw)"
          >
            {{ pointText(narrowPointSlotProps(raw)) }}
          </slot>
          <slot v-else name="tooltip" v-bind="narrowSlotProps(raw)">
            <span v-if="tooltipFormat" v-html="tooltipFormat(raw)" />
            <template v-else-if="raw.value == null">{{ raw.name }}</template>
            <template v-else>
              {{ raw.name }}: {{ formatTooltipValue(raw.value) }}
            </template>
          </slot>
        </template>
      </ChoroplethTooltip>
    </div>
  </ChartFullscreenHost>
</template>

<style scoped>
.choropleth-wrapper {
  /*
   * Override at the consumer level to change the legend/title panel fill:
   *   .my-map { --choropleth-legend-bg: rgba(0, 0, 0, 0.6); }
   * Defaults to the theme's page background so the panel reads as a
   * floating extension of the page surface.
   */
  --choropleth-legend-bg: var(--color-bg-0, #fff);

  /* Size container so the zoom hint can reposition on narrow maps. */
  container-type: inline-size;
}

/* HSA geometry and county→HSA lookups load lazily. Keep the SVG's full
 * intrinsic footprint while suppressing the incomplete grey/empty frame. */
.choropleth-wrapper.is-geometry-pending {
  visibility: hidden;
}

.choropleth-wrapper svg {
  display: block;
  /* Fluid scaling via viewBox: the SVG fills its container's width and the
   * browser derives height from the viewBox aspect ratio. Overridden when
   * `props.width` / `props.height` are explicitly set on the component. */
  width: 100%;
  height: auto;
}

.choropleth-wrapper.pannable svg {
  cursor: grab;
}

/* While expanded the wrapper is a flex column (inline style); the SVG keeps
   its prop-driven size otherwise, so stretch it to fill the expanded box. */
.choropleth-wrapper.is-fullscreen svg {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  width: 100%;
}

.choropleth-wrapper.pannable svg:active {
  cursor: grabbing;
}

/* Feature paths are created imperatively (rebuildPaths), so they carry no
   scoped data-v attribute — child rules for them need :deep() to match. */
.choropleth-wrapper :deep(.state-path) {
  cursor: pointer;
  outline: none;
}

/* Keyboard focus also takes the hover highlight; the ring tells it apart
   from a feature highlighted by `focus`. */
.choropleth-wrapper :deep(.state-path:focus-visible) {
  outline: 2px solid var(--color-primary, #0057b7);
  outline-offset: 1px;
}

/* City overlay svg: its top/left/width/height are pinned to the interaction
   svg's box in JS (renderCityLayer), matching the canvas backend — the wrapper
   may have an in-flow header above the map, so the map svg isn't at top:0.
   Painted above the map + canvas; non-interactive so hover/click pass through. */
.choropleth-city-overlay {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
}

/* City markers overlay. Default style is scheme-independent: dark dots and
   labels with a thin white halo read over any map fill, light or dark (a
   scheme-following halo left dark-mode labels haloed in near-black, barely
   separating them from dark fills). Override per instance with the custom
   properties below or the theme's marker keys. Marker/label sizes are set
   in JS (canonical units) so they stay a constant on-screen size under
   zoom. */
.choropleth-cities {
  --choropleth-city-marker: #1a1a1a;
  --choropleth-city-halo: #fff;
  --choropleth-city-label-color: #1a1a1a;
  font-family: var(--font-family, system-ui, sans-serif);
}

/* The dots/labels are created imperatively (renderCityLayer) and carry no
   scoped data-v attribute, so these rules need :deep() anchored on the
   templated group to match them. */
.choropleth-cities :deep(.choropleth-city-dot) {
  fill: var(--choropleth-city-marker);
  stroke: var(--choropleth-city-halo);
}

/* State-abbreviation labels (stateLabels). Inside labels get an inline
   contrast-picked fill (dark/light against their state's own fill, no
   halo); callouts and unresolvable fills use the same scheme-independent
   dark-text + white-halo default as the city layer. Sizes are set in JS
   (canonical units) so labels stay a constant on-screen size under zoom.
   Elements are created imperatively (renderStateLabelLayer), so rules need
   :deep() anchored on the templated group to match. */
.choropleth-state-labels {
  --choropleth-state-label-color: #1a1a1a;
  --choropleth-state-label-halo: #fff;
  font-family: var(--font-family, system-ui, sans-serif);
}

.choropleth-state-labels :deep(.choropleth-state-label) {
  fill: var(--choropleth-state-label-color);
  font-weight: 600;
}

.choropleth-state-labels :deep(.choropleth-state-label-halo) {
  stroke: var(--choropleth-state-label-halo);
  paint-order: stroke fill;
  stroke-linejoin: round;
}

.choropleth-state-labels :deep(.choropleth-state-leader) {
  stroke: var(--choropleth-state-label-color);
  opacity: 0.75;
}

/* Hover/click proxy over each label (rendered only when an interactive
   tooltip is configured, mouse devices only). The overlay svg is
   pointer-events: none; the hit rects opt back in. */
.choropleth-state-labels :deep(.choropleth-state-label-hit) {
  pointer-events: all;
  cursor: pointer;
}

.choropleth-cities :deep(.choropleth-city-label) {
  fill: var(--choropleth-city-label-color);
  stroke: var(--choropleth-city-halo);
  paint-order: stroke fill;
  stroke-linejoin: round;
  font-weight: 500;
}

/* Points overlay. Colors are custom properties so the theme (on the group),
   a category or a point (on its circle) and a stylesheet can each set
   them; radii and ring widths are set in JS (canonical units) so circles
   keep their on-screen size under zoom. Circles are created imperatively
   (rebuildPointEls), so rules for them need :deep(). */
.choropleth-points {
  font-family: var(--font-family, system-ui, sans-serif);
}

.choropleth-points :deep(.choropleth-point),
.choropleth-legend-point {
  fill: var(--choropleth-point-fill, var(--color-primary, #0057b7));
  fill-opacity: var(--choropleth-point-fill-opacity, 0.55);
  stroke: var(
    --choropleth-point-stroke,
    var(--choropleth-point-fill, var(--color-primary, #0057b7))
  );
}

.choropleth-points :deep(.choropleth-point) {
  outline: none;
}

/* Hover and keyboard focus take the map's highlight color; the ring tells
   keyboard focus apart. */
.choropleth-points :deep(.choropleth-point.is-active) {
  stroke: var(--choropleth-point-highlight);
}

.choropleth-points :deep(.choropleth-point:focus-visible) {
  outline: 2px solid var(--color-primary, #0057b7);
  outline-offset: 1px;
}

.choropleth-points :deep(.choropleth-point-label) {
  fill: var(--choropleth-point-label-color, #1a1a1a);
  stroke: var(--choropleth-point-label-halo, #fff);
  paint-order: stroke fill;
  stroke-linejoin: round;
  font-weight: 500;
}

.choropleth-canvas {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  /* Own compositor layer: without it WebKit repaints the surrounding
     page layer on every canvas frame (the same >100ms/frame pathology
     the svg renderer hit). Canvas mode implies interactivity, so the
     layer is always warranted. */
  will-change: transform;
}

/* Overlays the top of the map: absolutely positioned with no `top`, the
   box keeps its static position — the top edge of the svg that follows it
   in the markup — without taking up flow space. The text carries a
   page-color halo so it stays legible over map fills. */
.choropleth-zoom-hint {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 1;
  padding-top: 6px;
  text-align: center;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-secondary, #777);
  opacity: 0.6;
  pointer-events: none;
  text-shadow:
    1px 0 0 var(--color-bg-0, #fff),
    -1px 0 0 var(--color-bg-0, #fff),
    0 1px 0 var(--color-bg-0, #fff),
    0 -1px 0 var(--color-bg-0, #fff),
    0 0 3px var(--color-bg-0, #fff);
}

/* On narrow maps the overlay would cover content that matters — show the
   hint in flow above the map instead (the wrapper is the container). */
@container (max-width: 480px) {
  .choropleth-zoom-hint {
    position: static;
    padding: 0;
  }
}

/*
 * Title + legend overlay. Lives in HTML so its sizes are independent of
 * the SVG viewBox scaling — text stays at its declared px size at any
 * container width.
 */
.choropleth-header {
  /*
   * In-flow above the map — the map gets its full canvas, no overlap to
   * worry about. Centered via `width: fit-content` + `margin: auto`.
   */
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: fit-content;
  margin: 0 auto;
  padding: 8px 14px;
  border-radius: 4px;
  background: var(--choropleth-legend-bg);
  color: currentColor;
}

/* A header wide enough to reach the zoom controls in the corner (a long
   legend) stops short of them, and of the menu button opposite. */
.choropleth-wrapper.has-zoom-controls .choropleth-header {
  max-width: calc(100% - 96px);
}

.choropleth-title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  white-space: pre-line;
}

.choropleth-subtitle,
.choropleth-note {
  white-space: pre-line;
  opacity: 0.75;
}

.choropleth-subtitle {
  width: 100%;
}

/* Sits close under the title, inside the header's wider gap. */
.choropleth-title + .choropleth-subtitle {
  margin-top: -8px;
}

/* In flow under the map, so a saved image carries it below the map. */
.choropleth-note {
  margin-top: 6px;
}

.choropleth-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 14px;
  font-size: 13px;
  line-height: 1.2;
}

.choropleth-legend-title {
  font-weight: 600;
}

/* Continuous legend: the tick labels under the gradient unbalance the
   row's vertical centering, so anchor items to the top and line the title
   up with the gradient bar itself (line-height matches its 12px height). */
.choropleth-legend:has(.choropleth-legend-continuous) {
  align-items: flex-start;
}

.choropleth-legend:has(.choropleth-legend-continuous) .choropleth-legend-title {
  line-height: 12px;
}

.choropleth-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.choropleth-legend-swatch {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  display: inline-block;
  overflow: hidden;
}

.choropleth-legend-swatch > svg {
  display: block;
  width: 100%;
  height: 100%;
}

/* Sized by its attributes: outranks the map svg's fluid width above, in
   the expanded view too. */
.choropleth-wrapper .choropleth-legend .choropleth-legend-symbol {
  display: block;
  flex: none;
  width: auto;
  height: auto;
}

/* The size key: rings at the radii the map draws, each with its value. */
.choropleth-legend-sizes {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.choropleth-legend-size {
  fill: none;
  stroke: currentColor;
  stroke-opacity: 0.6;
}

.choropleth-legend-continuous {
  display: flex;
  flex-direction: column;
  width: 160px;
}

.choropleth-legend-gradient {
  height: 12px;
  border-radius: 2px;
}

.choropleth-legend-ticks {
  position: relative;
  height: 14px;
  margin-top: 4px;
  font-size: 11px;
  opacity: 0.7;
}

.choropleth-legend-ticks > span {
  position: absolute;
  transform: translateX(-50%);
}
</style>
