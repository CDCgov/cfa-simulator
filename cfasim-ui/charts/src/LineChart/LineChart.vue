<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";
import { formatNumber, type NumberFormat } from "@cfasim-ui/shared";
import ChartMenu from "../ChartMenu/ChartMenu.vue";
import ChartFullscreenHost from "../_shared/ChartFullscreenHost.vue";
import { useChartPartVisibility } from "../_shared/useChartPartVisibility.js";
import ChartSizeControls from "../ChartMenu/ChartSizeControls.vue";
import {
  snap,
  formatTick,
  tickDecimals,
  zoomExtent,
  computeTickValues,
  computeLogTickValues,
  scaleFraction,
  clampExtentForScale,
  seriesToCsv,
  resolveCsvOverride,
  useChartFoundation,
  useChartCommon,
  makeTooltipValueFormatter,
  ChartAnnotations,
  ChartIntervals,
  ChartTooltipContent,
  ChartGridLines,
  resolveGridStyle,
  type GridStyle,
  seriesIntervals,
  resolveIntervalStyle,
  type ChartInterval,
  type IntervalStyle,
  type ChartTooltipInterval,
  ChartAxisLabels,
  ChartText,
  ChartZoomControls,
  ChartPlotClip,
  ChartBrushRect,
  ChartLegendToggles,
  useLegendToggle,
  useLegendHighlight,
  positionLegendItems,
  INLINE_LEGEND_ROW_HEIGHT,
  layoutMarkerLabels,
  markerDashArray,
  markerPillPadding,
  markerLabelBox,
  markerPillPath,
  nearestSortedIndex,
  pickContrastColor,
  blendStyle,
  resolveLabelStyle,
  parseDate,
  isDateXAxis,
  toNumericX,
  textWidthOrEstimate,
  tickLabelsFit,
  useChartFontFamily,
  type ChartXInput,
  pickDateTicks,
  placedDateTicks,
  formatDate,
  type ChartData,
  type LabelStyle,
  type DateFormat,
  type DateTickUnit,
  type DateTimezone,
  type ChartCommonProps,
  type ChartHoverPayload,
  type ChartTooltipBaseProps,
  type ChartTooltipValue,
  type BlendMode,
  type LineMarkStyle,
  lineDashArray,
  dotShapePath,
  LINE_DASH,
  LEGEND_DASH,
  type DotShape,
  type PerPoint,
  type PointContext,
  atPoint,
  isPointFn,
  uniformPoint,
  LEGEND_DOT_MAX_RADIUS,
  colorScaleDomain,
  colorScaleFn,
  colorRampStops,
  layoutColorScaleLegend,
  ChartColorScaleLegend,
  type ColorScaleLegendLayout,
  lineColorGradient,
  type ColorScale,
  type ChartMarker,
  type ChartMarkerDragPayload,
  type ChartPadding,
  type BrushBox,
  type PlotClipEdges,
  curvePath,
  visitCurveWindow,
  reverseCurvePath,
  type CurvePoint,
  type LineCurve,
  CARTESIAN_LEFT_PADDING,
  FACET_LEFT_PADDING,
  shiftExtent,
  useFacetPanel,
  useFacetZoom,
} from "../_shared/index.js";

/**
 * Numeric input accepted by the chart. `number[]` and any standard numeric
 * typed array are supported, so the output of
 * `ModelOutput.column('x')` (e.g. a `Float64Array`) can be passed directly
 * without copying into a plain array.
 */
export type LineChartData = ChartData;

/**
 * Accepted shapes for an `x` array. Numeric arrays (typed or plain) plot
 * as numbers; string-or-`Date` arrays trigger date-axis mode when every
 * element parses. See the `timezone` prop and `dateAxis` module.
 */
export type LineChartXInput = ChartXInput;

/**
 * A single line/dot series. Inherits visual styling
 * (`color`, `strokeWidth`, `dashed`, `opacity`, `blendMode`, `dots`,
 * `dotRadius`, `legend`, `showInLegend`) from `LineMarkStyle`, shared
 * with `BarChart`'s `BarSummaryLine`.
 */
export interface Series extends LineMarkStyle {
  /**
   * Y-values. One of `y` or `data` must be supplied; `y` wins if both
   * are set.
   */
  y?: LineChartData;
  /** Y-values (alternative name for `y`). */
  data?: LineChartData;
  /**
   * Optional x-values, parallel to `y`/`data`. When set, the chart
   * plots points at the given x positions (irregular spacing supported).
   * When omitted, points are plotted at indices 0, 1, 2, ... Accepts
   * date strings or `Date` objects to enable date-axis mode.
   */
  x?: LineChartXInput;
  /** Overrides `opacity` for the line stroke only. */
  lineOpacity?: number;
  /** Overrides `opacity` for the dots only; one value or one per point. */
  dotOpacity?: PerPoint<number>;
  /** Draw the line. Default true. */
  line?: boolean;
  /**
   * Draw a page-colored stroke behind the line so it stays visually
   * separated from overlapping series and busy backgrounds. Has no
   * effect when `line` is `false`.
   */
  outline?: boolean;
  /**
   * Outline stroke color. Defaults to the page background
   * (`var(--color-bg-0, #fff)`). Only applies when `outline` is true.
   */
  outlineColor?: string;
  /**
   * Total extra width added to the line's `strokeWidth` for the outline
   * (split evenly on each side). Defaults to `4`. Only applies when
   * `outline` is true.
   */
  outlineWidth?: number;
  /**
   * Colors the series through the chart's `colorScale`: one number
   * colors the whole series (e.g. a trajectory by its parameter value),
   * an array parallel to `y` colors each point and the line with a
   * gradient between them. Wins over `color`, which stays the fallback
   * for missing values.
   */
  colorValue?: number | ArrayLike<number>;
  /** Dot fill color; one color or one per point. Defaults to `color`. */
  dotFill?: PerPoint<string>;
  dotStroke?: string;
  /**
   * Whether this series contributes a value to the tooltip and shows a
   * hover dot. Defaults to true. The series line/dots are still drawn.
   */
  showInTooltip?: boolean;
  /**
   * Names this series' row in the default tooltip. Defaults to `legend`.
   * Once any row is named, unnamed series drop out of the default
   * tooltip (their hover dots stay), so fan trajectories without a
   * legend leave only the named lines.
   */
  tooltipLabel?: string;
  /**
   * Low bound of an interval at each point, parallel to `y`/`data`.
   * With `upper`, draws a whisker at every point where both bounds are
   * finite, in the series color. Bounds are absolute y values.
   */
  lower?: LineChartData;
  /** High bound of an interval at each point, parallel to `y`/`data`. */
  upper?: LineChartData;
  /** Styling for this series' `lower` / `upper` whiskers. */
  intervalStyle?: IntervalStyle;
}

export interface Area {
  upper: LineChartData;
  lower: LineChartData;
  /** Optional x-values parallel to `upper`/`lower`. See `Series.x`. */
  x?: LineChartXInput;
  /** How both edges connect their points. Defaults to the chart's `curve`. */
  curve?: LineCurve;
  /**
   * The area's own value at each point, parallel to `upper`/`lower`. When
   * set, the tooltip shows it instead of the band's range, as for a layer
   * of a stacked area chart (see `stackAreas`).
   */
  value?: LineChartData;
  color?: string;
  opacity?: number;
  /** Label shown in the inline legend. */
  legend?: string;
  /**
   * Whether this area appears in the inline legend. Defaults to true.
   * Has no effect when `legend` is unset.
   */
  showInLegend?: boolean;
  /**
   * Whether a named area shows its range at the hovered x in the default
   * tooltip. Defaults to true. Unnamed areas never do.
   */
  showInTooltip?: boolean;
  /**
   * Names this area's tooltip row without adding a legend entry.
   * Defaults to `legend`.
   */
  tooltipLabel?: string;
  /**
   * CSS `mix-blend-mode` applied to the area fill. Lets overlapping
   * areas (e.g. confidence bands) combine their colors instead of one
   * obscuring the other.
   */
  blendMode?: BlendMode;
}

export interface AreaSection {
  /** Index into the series array. When omitted, fills the full chart height with no line. */
  seriesIndex?: number;
  /** Start x-index (inclusive). Defaults to the first point. */
  startIndex?: number;
  /** End x-index (inclusive). Defaults to the last point. */
  endIndex?: number;
  /**
   * Start of the section as an x value, in place of `startIndex`: a number,
   * or a date on a date axis. A section on a series covers its points from
   * here on; one without a series starts exactly here.
   */
  startX?: number | string | Date;
  /** End of the section as an x value, in place of `endIndex`. */
  endX?: number | string | Date;
  /** Fill color; defaults to referenced series color */
  color?: string;
  /** Fill opacity; defaults to 0.15 */
  opacity?: number;
  /** Primary label text (e.g. "Day 36–63") */
  label?: string;
  /** Secondary description text (e.g. "40.0M vaccines administered") */
  description?: string;
  /**
   * Stroke width of the highlighted line segment, or of the vertical
   * boundary lines when there is no `seriesIndex` (default: 2; 0 hides).
   */
  strokeWidth?: number;
  /** Color of that line; defaults to `color` */
  lineColor?: string;
  /** Dashed stroke pattern */
  dashed?: boolean;
  /** Color of the bar under a labeled section's fill; defaults to `color` */
  barColor?: string;
  /** Width of the bar under a labeled section's fill (default: 1) */
  barWidth?: number;
  /** Opacity of the bar under a labeled section's fill (default: 0.5) */
  barOpacity?: number;
  /** Label placement: "below" (default) renders below chart, "inline" renders in legend row, false hides label */
  legend?: "inline" | "below" | false;
  /**
   * Style for the area section's primary label text. Defaults: font-size
   * 11, font-weight 600, color taken from the section's `color`.
   */
  inlineLabelStyle?: LabelStyle;
  /**
   * Style for the area section's secondary description text. Defaults:
   * font-size 11, currentColor at 0.6 opacity. Providing `color` drops
   * the default opacity.
   */
  inlineDescriptionStyle?: LabelStyle;
}

/** Vertical spacing of the below-chart area section labels, in pixels. */
export interface AreaSectionLayout {
  /** Distance from the plot bottom to the bar under the fill. Default: 26. */
  barOffset?: number;
  /** Gap between the bar and the first label row. Default: 6. */
  labelGap?: number;
  /** Height of each stacked label row. Default: 32. */
  rowHeight?: number;
}

export interface LineChartProps extends ChartCommonProps {
  /** Y-values. Equivalent to `data`. If both are set, `y` wins. */
  y?: LineChartData;
  /** Y-values (alternative name for `y`). */
  data?: LineChartData;
  /**
   * Optional x-values paired with `y`/`data`. When provided, points
   * are plotted at the given x positions instead of at their indices.
   * Ignored when `series` is used — set `x` on each `Series` instead.
   * Accepts date strings or `Date` objects to enable date-axis mode.
   */
  x?: LineChartXInput;
  series?: Series[];
  areas?: Area[];
  areaSections?: AreaSection[];
  /** Spacing of the below-chart `areaSections` labels. See `AreaSectionLayout`. */
  areaSectionLayout?: AreaSectionLayout;
  /**
   * Vertical marker lines spanning the full plot height, each with an
   * optional label just above the top of the line. Markers are
   * draggable along the x-axis by default — bind with
   * `v-model:markers` to receive position updates. Labels are painted
   * above all series with a legibility outline, and labels that would
   * overlap drop down to the next row. See `ChartMarker`.
   */
  markers?: ChartMarker[];
  /**
   * Vertical gap in pixels between marker-label baselines and the top
   * of the marker lines (the top of the plot). Increase for more
   * clearance. The chart reserves top padding for the labels
   * automatically (`markerLabelGap` plus the tallest label font size).
   * Default: 7.
   */
  markerLabelGap?: number;
  lineOpacity?: number;
  /**
   * Maps series `colorValue`s to colors, with a gradient legend in the
   * inline legend row. See `ColorScale`. Only needed to change the
   * defaults: any `colorValue` uses viridis over the values' extent.
   */
  colorScale?: ColorScale;
  /**
   * Default `curve` for every series and area; one set on a series or
   * area wins. `"linear"` (default), `"step"`, `"step-before"`,
   * `"step-after"` or `"monotone"`. See `LineCurve`.
   */
  curve?: LineCurve;
  /**
   * Lowest value the y axis must include. The axis still extends below
   * it when the data does; it never clips. Ignored on a log axis when
   * `<= 0`.
   */
  yMin?: number;
  /**
   * Highest value the y axis must include. The axis still extends above
   * it when the data does; it never clips.
   */
  yMax?: number;
  /**
   * Scale type for the y axis. `"linear"` (default) maps values directly
   * to pixels; `"log"` uses a base-10 log mapping. On a log axis,
   * non-positive values collapse to the visible minimum, and `yMin <= 0`
   * is ignored.
   */
  yScaleType?: "linear" | "log";
  /**
   * Lowest value the x axis must include when any series or area has
   * explicit `x` values. The axis still extends below it when the data
   * does; it never clips. On a date axis, accepts a `Date`, a date
   * string or epoch ms. With index-based x it is instead the offset of
   * the first point (e.g. `xMin: 10` starts the x axis at 10 instead of
   * 0).
   */
  xMin?: number | string | Date;
  /**
   * Highest value the x axis must include, in the units the axis shows
   * (so it respects an index-based `xMin`). The axis still extends above
   * it when the data does; it never clips. On a date axis, accepts a
   * `Date`, a date string or epoch ms.
   */
  xMax?: number | string | Date;
  /**
   * Tick placement on the x-axis. Number = interval in data units
   * (respecting `xMin`, e.g. `7` ticks every 7 days). Array = explicit tick
   * values in data space; values outside the axis range are dropped.
   * When omitted, ticks are chosen automatically. On a date axis the
   * units are milliseconds (an interval steps from the axis start; an
   * array holds epoch-ms values) and the default label format follows the
   * interval: days, weeks, months or years.
   */
  xTicks?: number | number[];
  /**
   * Tick placement on the y-axis. Number = interval in data units. Array =
   * explicit tick values; values outside the data range are dropped. When
   * omitted, ticks are chosen automatically.
   */
  yTicks?: number | number[];
  /**
   * Formatter for x-axis tick labels. On a numeric axis, accepts a
   * preset name, a printf-style format string, or a function (the
   * two-arg `(value, index)` form is also supported for index-based
   * labels — see `formatNumber` in `@cfasim-ui/shared`). On a date
   * axis (auto-detected when every x value parses as a date), accepts
   * a `DateFormat` instead — see the `dateAxis` module.
   */
  xTickFormat?:
    NumberFormat | ((value: number, index: number) => string) | DateFormat;
  /**
   * Timezone used when parsing offset-less ISO strings and rendering
   * date-axis tick labels. `"utc"` (default) keeps visuals consistent
   * across viewers; `"local"` uses the browser timezone. Ignored on a
   * numeric axis.
   */
  timezone?: DateTimezone;
  /**
   * Formatter for y-axis tick labels. Accepts a preset name, a printf-style
   * format string, or a function. See `formatNumber` in `@cfasim-ui/shared`.
   */
  yTickFormat?: NumberFormat;
  /**
   * Where the y tick labels sit: `"beside"` the axis (default), or
   * `"above"` their grid lines, which then start at the chart's left edge
   * in place of the axis line. `"above"` takes only the width of the labels
   * from the plot, for small charts; pair it with `yGrid`.
   */
  yTickLabelPosition?: "beside" | "above";
  /**
   * @deprecated Use `xTickFormat` (e.g. `(_, i) => labels[i]`) together
   * with `xTicks` for explicit control. Still honored for tooltip x-labels
   * and as a default x-tick formatter when `xTickFormat` is not provided.
   */
  xLabels?: string[];
  /**
   * Draw a vertical grid line at each x tick. `true` uses the chart's
   * `gridStyle` (or the defaults); pass a `GridStyle` to style this axis'
   * lines on their own. Default off.
   */
  xGrid?: boolean | GridStyle;
  /** Draw a horizontal grid line at each y tick. Same values as `xGrid`. */
  yGrid?: boolean | GridStyle;
  /**
   * Accessible name of the plot's keyboard stop, which steps the tooltip
   * through the data with the arrow keys. Default: `"Data points"`.
   */
  tooltipKeyboardLabel?: string;
}

const props = withDefaults(defineProps<LineChartProps>(), {
  lineOpacity: 1,
  menu: true,
  tooltipClamp: "window",
  tooltipKeyboardLabel: "Data points",
  yScaleType: "linear",
  markerLabelGap: 7,
});

const {
  chartAriaLabel,
  chartRole,
  axisLabelResolved,
  tickLabelResolved,
  legendResolved,
  hasTooltipSlot,
  chartTitleStyle,
  chartSubtitleStyle,
  chartNoteStyle,
  subtitleId,
  noteId,
  describedBy,
  chartTooltipTrigger,
  chartYTickLabelPosition,
} = useChartCommon(props);

/** Set when the chart is a panel of a `ChartFacets`. */
const facetPanel = useFacetPanel();
const facetGroup = facetPanel?.group;
/** In its place among the other panels, rather than expanded out of it. */
const isFacet = computed(() => !!facetPanel && !isFullscreen.value);
const showsYAxis = computed(() => !isFacet.value || facetPanel!.showsYAxis());
const shownYLabel = computed(() =>
  showsYAxis.value ? props.yLabel : undefined,
);

const xGridStyle = computed(() =>
  resolveGridStyle(props.xGrid, props.gridStyle),
);
const yGridStyle = computed(() =>
  resolveGridStyle(props.yGrid, props.gridStyle),
);

// The template root is a ChartFullscreenHost, which moves the wrapper into
// its dialog, so fallthrough attrs (class, style, data-*, id…) can't
// auto-inherit: forward them onto the wrapper manually.
defineOptions({ inheritAttrs: false });

const emit = defineEmits<{
  /** The chart expanded to fill the window, or collapsed. */
  (e: "update:fullscreen", expanded: boolean): void;
  (e: "hover", payload: ChartHoverPayload): void;
  (e: "update:hiddenSeries", hidden: string[]): void;
  /** Legend label under the pointer or focus, `null` when it leaves. */
  (e: "legendHover", label: string | null): void;
  /** Legend item clicked, before any toggle it triggers. */
  (e: "legendClick", label: string): void;
  (e: "update:markers", markers: ChartMarker[]): void;
  (e: "markerDrag", payload: ChartMarkerDragPayload): void;
  (e: "markerDragEnd", payload: ChartMarkerDragPayload): void;
}>();

defineSlots<{
  tooltip?(
    props: ChartTooltipBaseProps & {
      xLabel?: string;
      /** Named `areas` covering the hovered x. */
      areas: ChartTooltipInterval[];
    },
  ): unknown;
}>();

/**
 * Internal series shape where `data` (y-values) is always resolved and
 * `x` is narrowed to numeric (date inputs have already been parsed to
 * epoch-ms). `Series.y` takes precedence over `Series.data`.
 */
type ResolvedSeries = Omit<Series, "data" | "y" | "x"> & {
  data: LineChartData;
  x?: LineChartData;
};

/** Same shape as `Area` but with `x` narrowed to numeric post-parse. */
type ResolvedArea = Omit<Area, "x"> & { x?: LineChartData };

const EMPTY_DATA: readonly number[] = [];

/**
 * Yields every user-supplied `x` array on the component (top-level,
 * per-series, per-area). Used both for date auto-detection and for the
 * single-pass resolution that converts strings/Dates to numeric ms.
 */
function* xInputs(p: LineChartProps): Iterable<LineChartXInput> {
  if (p.x && p.x.length > 0) yield p.x;
  if (p.series) {
    for (const s of p.series) if (s.x && s.x.length > 0) yield s.x;
  }
  if (p.areas) {
    for (const a of p.areas) if (a.x && a.x.length > 0) yield a.x;
  }
}

const formatTooltipValue = makeTooltipValueFormatter(
  () => props.tooltipValueFormat,
  () => props.yTickFormat,
);

const tz = computed<DateTimezone>(() => props.timezone ?? "utc");

/**
 * Single-pass resolution of x-axis mode + resolved series and areas.
 * Date auto-detection (`isAllDates` per input array) and date→ms
 * conversion (`toNumericX`) both call `parseDate`; this computed
 * makes sure each user-supplied x value is parsed exactly once per
 * render even though we have multiple consumers.
 */
const resolvedXAxis = computed<{
  isDate: boolean;
  isEmpty: boolean;
  series: ResolvedSeries[];
  areas: ResolvedArea[];
}>(() => {
  const z = tz.value;
  let isDate = isDateXAxis(xInputs(props), z);

  const series: ResolvedSeries[] =
    props.series && props.series.length > 0
      ? props.series.map((s) => ({
          ...s,
          data: s.y ?? s.data ?? EMPTY_DATA,
          x: toNumericX(s.x, isDate, z),
        }))
      : (() => {
          const topY = props.y ?? props.data;
          return topY
            ? [{ data: topY, x: toNumericX(props.x, isDate, z) }]
            : [];
        })();

  const areas: ResolvedArea[] = (props.areas ?? []).map((a) => ({
    ...a,
    x: toNumericX(a.x, isDate, z),
  }));

  // With nothing plotted there are no x values to detect dates from, so
  // a date `xMin` / `xMax` decides, and the empty chart gets a date axis.
  const isEmpty =
    series.every((s) => s.data.length === 0) &&
    areas.every((a) => a.upper.length === 0 && a.lower.length === 0);
  if (!isDate) {
    isDate =
      isEmpty &&
      [props.xMin, props.xMax].some(
        (limit) => typeof limit !== "number" && parseDate(limit, z) !== null,
      );
  }

  return { isDate, isEmpty, series, areas };
});

// An empty facet takes the kind of axis its neighbors have.
const xIsDate = computed(
  () =>
    resolvedXAxis.value.isDate ||
    (resolvedXAxis.value.isEmpty && !!facetGroup?.hasDateX.value),
);

/** The `colorScale` applied to series `colorValue`s; null when none has one. */
const colorScaleResolved = computed(() => {
  const values = (props.series ?? []).map((s) => s.colorValue);
  if (values.every((v) => v === undefined)) return null;
  const domain = colorScaleDomain(values, props.colorScale?.domain);
  if (!domain) return null;
  const scale = props.colorScale;
  return {
    domain,
    colorAt: colorScaleFn(scale?.range, domain),
    range: scale?.range,
    label: scale?.label,
    format:
      scale?.format ?? ((v: number) => formatTick(v, tickDecimals(domain))),
    legend: scale?.legend !== false,
  };
});

/** A series' color at point `i` from its `colorValue`, if it has one. */
function scaleColorAt(s: ResolvedSeries, i: number): string | undefined {
  const cv = s.colorValue;
  const scale = colorScaleResolved.value;
  if (cv === undefined || !scale) return undefined;
  return scale.colorAt(Number(typeof cv === "number" ? cv : cv[i]));
}

// A single `colorValue` becomes the series' color, so the legend,
// tooltip, hover dot and whiskers all follow it.
const allSeries = computed<ResolvedSeries[]>(() =>
  resolvedXAxis.value.series.map((s) => {
    if (typeof s.colorValue !== "number") return s;
    const color = scaleColorAt(s, 0);
    return color ? { ...s, color } : s;
  }),
);
const allAreas = computed<ResolvedArea[]>(() => resolvedXAxis.value.areas);

/**
 * Point colors of series with an array `colorValue`, parallel to their
 * data. Kept apart from pixel geometry so zoom and resize do not
 * re-interpolate them.
 */
const seriesPointColors = computed(() =>
  allSeries.value.map((s) => {
    const cv = s.colorValue;
    const scale = colorScaleResolved.value;
    if (!scale || cv === undefined || typeof cv === "number") return null;
    return Array.from({ length: s.data.length }, (_, i) =>
      scale.colorAt(Number(cv[i])),
    );
  }),
);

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
const chartDescribedBy = computed(() =>
  describedBy(shownSubtitle.value, shownNote.value),
);

const {
  isHidden,
  toggle: toggleLegend,
  isolate: isolateLegend,
} = useLegendToggle({
  hidden: () => props.hiddenSeries,
  legendShown: () => legendShown.value,
  onUpdate: (hidden) => emit("update:hiddenSeries", hidden),
});

const {
  hitTargets: legendHitTargets,
  setHighlight,
  dimFor,
  dimForSeries,
  dimForInterval,
} = useLegendHighlight({
  enabled: () => props.legendHighlight,
  toggle: () => props.legendToggle,
  isHidden,
  seriesLabel: (i) => allSeries.value[i]?.legend,
  onChange: (label) => emit("legendHover", label),
});

// The legend leaves without a mouseleave or blur when the chart collapses.
watch(legendShown, (shown) => {
  if (!shown) setHighlight(null);
});

const maxLen = computed(() => {
  let m = 0;
  for (const s of allSeries.value) {
    if (s.data.length > m) m = s.data.length;
  }
  for (const a of allAreas.value) {
    if (a.upper.length > m) m = a.upper.length;
    if (a.lower.length > m) m = a.lower.length;
  }
  return m;
});

/** True when any series/area supplies explicit x-values (irregular x mode). */
const hasExplicitX = computed(
  () =>
    allSeries.value.some((s) => s.x != null) ||
    allAreas.value.some((a) => a.x != null),
);

/** Data-space x value for the i-th point of a series. */
function seriesXAt(s: { x?: LineChartData }, i: number): number {
  return s.x ? Number(s.x[i]) : i;
}

/** Data-space x value for the i-th point of an area. */
function areaXAt(a: ResolvedArea, i: number): number {
  return a.x ? Number(a.x[i]) : i;
}

/** True when `xMin` is an axis limit rather than the index offset. */
const xMinIsLimit = computed(() => hasExplicitX.value || xIsDate.value);

/**
 * Display-only offset: added to tick values and tooltip x-labels so
 * `xMin: 10` with index-based data shows "10, 11, …" without changing
 * where points are drawn. Ignored when explicit `x` is provided.
 */
const xDisplayOffset = computed(() =>
  xMinIsLimit.value || typeof props.xMin !== "number" ? 0 : props.xMin,
);

/** A displayed x value in the chart's internal x coordinate space. */
function toInternalX(x: number | string | Date): number {
  if (xIsDate.value) {
    return typeof x === "number" ? x : (parseDate(x, tz.value) ?? NaN);
  }
  return Number(x) - xDisplayOffset.value;
}

/** `xMin` / `xMax` in internal x units; undefined where unset or unusable. */
const xLimits = computed(() => {
  const limit = (value: number | string | Date | undefined) => {
    if (value == null) return undefined;
    const x = toInternalX(value);
    return isFinite(x) ? x : undefined;
  };
  return {
    min: xMinIsLimit.value ? limit(props.xMin) : undefined,
    max: limit(props.xMax),
  };
});

/**
 * Top-level `intervals` in internal x units (the display offset removed,
 * as for annotations), minus any tied to a legend-hidden series.
 */
const topIntervals = computed<ChartInterval[]>(() => {
  const out: ChartInterval[] = [];
  for (const iv of props.intervals ?? []) {
    if (iv.seriesIndex !== undefined) {
      const s = allSeries.value[iv.seriesIndex];
      if (!s || isHidden(s.legend)) continue;
    }
    out.push({ ...iv, x: iv.x - xDisplayOffset.value });
  }
  return out;
});

/** Series color for a standalone interval tied to a series. */
function intervalColor(iv: ChartInterval): string | undefined {
  return iv.seriesIndex === undefined
    ? undefined
    : allSeries.value[iv.seriesIndex]?.color;
}

/** X extent of the plotted data alone, before `xMin` / `xMax`. */
const xDataExtent = computed(() => {
  let min = Infinity;
  let max = -Infinity;
  for (const s of allSeries.value) {
    for (let i = 0; i < s.data.length; i++) {
      const v = seriesXAt(s, i);
      if (!isFinite(v)) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  for (const a of allAreas.value) {
    const n = Math.max(a.upper.length, a.lower.length);
    for (let i = 0; i < n; i++) {
      const v = areaXAt(a, i);
      if (!isFinite(v)) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  for (const iv of topIntervals.value) {
    if (!isFinite(iv.x)) continue;
    if (iv.x < min) min = iv.x;
    if (iv.x > max) max = iv.x;
  }
  return isFinite(min) ? { min, max } : null;
});

/** This chart's x range: the data's extent widened to `xMin` / `xMax`. */
const ownXExtent = computed(() => {
  const data = xDataExtent.value;
  const limits = xLimits.value;
  if (!data) {
    // With nothing plotted, the two limits alone can span the axis.
    const { min, max } = limits;
    if (min !== undefined && max !== undefined && min <= max) {
      return { min, max };
    }
    return null;
  }
  let { min, max } = data;
  if (limits.min !== undefined && limits.min < min) min = limits.min;
  if (limits.max !== undefined && limits.max > max) max = limits.max;
  return { min, max };
});

/** Full x-axis range: the facets' shared one, else this chart's. */
const xExtent = computed(() => {
  const shared = facetGroup?.xExtent.value;
  if (shared) return shiftExtent(shared, -xDisplayOffset.value);
  return ownXExtent.value ?? { min: 0, max: 0 };
});

/** Whiskers expanded from each visible series' `lower` / `upper`. */
const seriesIntervalList = computed<ChartInterval[]>(() => {
  const out: ChartInterval[] = [];
  allSeries.value.forEach((s, i) => {
    if (isHidden(s.legend) || !s.lower || !s.upper) return;
    out.push(
      ...seriesIntervals({
        data: s.data,
        lower: s.lower,
        upper: s.upper,
        xAt: (j) => seriesXAt(s, j),
        seriesIndex: i,
        style: { color: s.color, ...s.intervalStyle },
      }),
    );
  });
  return out;
});

/** Brushed x-window in internal x units; null shows the full extent. */
const zoomX = useFacetZoom(
  facetGroup?.zoomX,
  () => facetGroup!.sharesX.value,
  () => xDisplayOffset.value,
);
/** Brushed y-window from a box zoom; null rescales y to the visible data. */
const zoomY = useFacetZoom(facetGroup?.zoomY, () => facetGroup!.sharesY.value);

/** Visible x-range: the zoom window clamped to the data, else the full extent. */
const xDomain = computed(() => {
  const full = xExtent.value;
  const z = props.zoom ? zoomX.value : null;
  if (!z) return full;
  const min = Math.max(full.min, z.min);
  const max = Math.min(full.max, z.max);
  return max > min ? { min, max } : full;
});

const xZoomed = computed(
  () =>
    xDomain.value.min !== xExtent.value.min ||
    xDomain.value.max !== xExtent.value.max,
);

/** Active box-zoom y-window (box zoom needs `zoom === true`). */
const yWindow = computed(() => (props.zoom === true ? zoomY.value : null));

const isZoomed = computed(() => xZoomed.value || yWindow.value !== null);

const clipId = useId();

/** Deepest zoom per axis, as a multiple of that axis's full range. */
const MAX_ZOOM = 1e4;

function onZoomSelect(box: BrushBox) {
  if (!(xDomain.value.max > xDomain.value.min)) return;
  if (innerW.value <= 0 || innerH.value <= 0) return;
  const left = padding.value.left;
  const bottom = padding.value.top + innerH.value;
  // Read the current y extent before the x-window changes under it.
  const nextY = box.band
    ? zoomY.value
    : zoomExtent(
        (bottom - box.y1) / innerH.value,
        (bottom - box.y0) / innerH.value,
        extent.value,
        fullYExtent.value,
        props.yScaleType,
        MAX_ZOOM,
      );
  zoomX.value = zoomExtent(
    (box.x0 - left) / innerW.value,
    (box.x1 - left) / innerW.value,
    xDomain.value,
    xExtent.value,
    "linear",
    MAX_ZOOM,
  );
  zoomY.value = nextY;
}

function resetZoom() {
  zoomX.value = null;
  zoomY.value = null;
}

function xPixel(v: number): number {
  const { min, max } = xDomain.value;
  const range = max - min || 1;
  return padding.value.left + ((v - min) / range) * innerW.value;
}

/**
 * Whether point `i`, or the line through its neighbors up to `reach`
 * points away, can reach the x-window. Lets path building skip offscreen
 * points while zoomed.
 */
function nearWindow(
  xAt: (i: number) => number,
  i: number,
  n: number,
  win: { min: number; max: number },
  reach = 1,
): boolean {
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = Math.max(0, i - reach); k <= Math.min(n - 1, i + reach); k++) {
    const x = xAt(k);
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return hi >= win.min && lo <= win.max;
}

/**
 * Neighbors kept past the zoom window while culling: one for the segment
 * crossing the edge, two for a monotone curve, whose tangent at that
 * neighbor depends on the point beyond it.
 */
function curveReach(curve: LineCurve | undefined): number {
  return curve === "monotone" ? 2 : 1;
}

/** Zoom window for culling path geometry; null when showing everything. */
const cullWindow = computed(() => (xZoomed.value ? xDomain.value : null));

/**
 * Y extent of the data, optionally limited to what an x-window shows. Null
 * when that is nothing.
 */
function dataYExtent(win: { min: number; max: number } | null) {
  let min = Infinity;
  let max = -Infinity;
  let smallestPositive = Infinity;
  const visit = (v: number) => {
    if (!isFinite(v)) return;
    if (v < min) min = v;
    if (v > max) max = v;
    if (v > 0 && v < smallestPositive) smallestPositive = v;
  };
  for (const s of allSeries.value) {
    if (isHidden(s.legend)) continue;
    if (win) {
      visitCurveWindow(
        s.data.length,
        (i) => seriesXAt(s, i),
        (i) => Number(s.data[i]),
        win,
        seriesCurve(s),
        visit,
      );
    } else for (const v of s.data) visit(v);
  }
  for (const a of allAreas.value) {
    if (isHidden(a.legend)) continue;
    for (const band of [a.upper, a.lower]) {
      if (win) {
        visitCurveWindow(
          band.length,
          (i) => areaXAt(a, i),
          (i) => Number(band[i]),
          win,
          a.curve ?? props.curve,
          visit,
        );
      } else for (const v of band) visit(v);
    }
  }
  for (const list of [topIntervals.value, seriesIntervalList.value]) {
    for (const iv of list) {
      if (win && (iv.x < win.min || iv.x > win.max)) continue;
      visit(iv.lower);
      visit(iv.upper);
      if (iv.value !== undefined) visit(iv.value);
    }
  }
  if (!isFinite(min)) return null;
  if (props.yMin != null && props.yMin < min) min = props.yMin;
  if (props.yMax != null && props.yMax > max) max = props.yMax;
  return clampExtentForScale(min, max, props.yScaleType, smallestPositive);
}

function withRange(y: { min: number; max: number } | null | undefined) {
  if (!y) return { min: 0, max: 0, range: 1 };
  return { min: y.min, max: y.max, range: y.max - y.min || 1 };
}

const ownYExtent = computed(() => dataYExtent(null));
const ownVisibleYExtent = computed(() =>
  xZoomed.value ? dataYExtent(xDomain.value) : ownYExtent.value,
);

const fullYExtent = computed(() =>
  withRange(facetGroup?.yExtent.value ?? ownYExtent.value),
);

/** Y extent of the data the x-window shows. */
const visibleYExtent = computed(() =>
  withRange(facetGroup?.visibleYExtent.value ?? ownVisibleYExtent.value),
);

/**
 * Visible y extent: a box zoom's window, else the data's extent. While
 * only x is zoomed, y rescales to what the x-window shows.
 */
const extent = computed(() => {
  return yWindow.value ? withRange(yWindow.value) : visibleYExtent.value;
});

/**
 * Plot edges the zoom window does not cut through: the x edges clamped
 * to the data's extent, and the y edges while y rescales to the visible
 * data (or a box edge at or past it). Marks on those edges are left whole.
 */
const clipOpen = computed<PlotClipEdges>(() => {
  const x = xDomain.value;
  const fx = xExtent.value;
  const y = extent.value;
  const vy = visibleYExtent.value;
  return {
    left: x.min <= fx.min,
    right: x.max >= fx.max,
    bottom: y.min <= vy.min,
    top: y.max >= vy.max,
  };
});

function yPixel(v: number): number {
  const { min, max } = extent.value;
  const py = padding.value.top + innerH.value;
  return py - scaleFraction(v, min, max, props.yScaleType) * innerH.value;
}

function toPath(s: ResolvedSeries): string {
  const data = s.data;
  if (data.length === 0) return "";
  const win = cullWindow.value;
  const xAt = (i: number) => seriesXAt(s, i);
  const curve = seriesCurve(s);
  const reach = curveReach(curve);
  let d = "";
  // A run of finite, kept points; `from`..`to` is the part to draw, the
  // rest is context that shapes the curve just past the window.
  let run: CurvePoint[] = [];
  let from = -1;
  let to = -1;
  const flush = () => {
    if (from >= 0) d += curvePath(run, curve, { from, to });
    run = [];
    from = to = -1;
  };
  for (let i = 0; i < data.length; i++) {
    const xv = seriesXAt(s, i);
    if (
      !isFinite(data[i]) ||
      !isFinite(xv) ||
      (win && !nearWindow(xAt, i, data.length, win, reach))
    ) {
      flush();
      continue;
    }
    if (!win || reach === 1 || nearWindow(xAt, i, data.length, win)) {
      if (from < 0) from = run.length;
      to = run.length;
    }
    run.push({ x: xPixel(xv), y: yPixel(data[i]) });
  }
  flush();
  return d;
}

function seriesCurve(s: ResolvedSeries): LineCurve | undefined {
  return s.curve ?? props.curve;
}

interface DotPoint {
  x: number;
  y: number;
  r: number;
  fill: string;
  opacity: number;
  /** Path of a non-circular `dotShape`; a circle has none. */
  d?: string;
}

/** The point a `PerPoint` style function styles at `index`. */
function pointContext(
  s: ResolvedSeries,
  seriesIndex: number,
  index: number,
): PointContext {
  return {
    value: s.data[index],
    index,
    x: seriesXAt(s, index) + xDisplayOffset.value,
    seriesIndex,
    color: s.color ?? "currentColor",
  };
}

/** Radius of the dot a series draws at `index`. */
function dotRadiusAt(
  s: ResolvedSeries,
  index: number,
  point?: PointContext,
): number {
  return atPoint(s.dotRadius, index, point) ?? (s.strokeWidth ?? 1.5) + 1;
}

/** Dot positions with their `PerPoint` styles resolved. */
function toPoints(s: ResolvedSeries, seriesIndex: number): DotPoint[] {
  const data = s.data;
  const pts: DotPoint[] = [];
  const zoomed = cullWindow.value !== null;
  const left = padding.value.left;
  const right = left + innerW.value;
  const color = s.color ?? "currentColor";
  const fn = [s.dotRadius, s.dotFill, s.dotOpacity].some(isPointFn);
  for (let i = 0; i < data.length; i++) {
    const xv = seriesXAt(s, i);
    if (!isFinite(data[i]) || !isFinite(xv)) continue;
    const point = fn ? pointContext(s, seriesIndex, i) : undefined;
    const x = xPixel(xv);
    const r = dotRadiusAt(s, i, point);
    // Cull by the whole circle: a large radius can reach into the window.
    if (zoomed && (x + r < left || x - r > right)) continue;
    const y = yPixel(data[i]);
    pts.push({
      x,
      y,
      r,
      d: dotShapePath(s.dotShape, x, y, r),
      fill:
        atPoint(s.dotFill, i, point) ??
        seriesPointColors.value[seriesIndex]?.[i] ??
        color,
      opacity:
        atPoint(s.dotOpacity, i, point) ?? s.opacity ?? props.lineOpacity,
    });
  }
  return pts;
}

function toAreaPath(a: ResolvedArea): string {
  const len = Math.min(a.upper.length, a.lower.length);
  if (len === 0) return "";
  const curve = a.curve ?? props.curve;
  const reach = curveReach(curve);
  const win = cullWindow.value;
  const xAt = (i: number) => areaXAt(a, i);
  // Contiguous runs where both bands and x are finite, each with the part
  // to draw (`from`..`to`) as in `toPath`.
  const runs: { idx: number[]; from: number; to: number }[] = [];
  let run = { idx: [] as number[], from: -1, to: -1 };
  const flush = () => {
    if (run.from >= 0) runs.push(run);
    run = { idx: [], from: -1, to: -1 };
  };
  for (let i = 0; i < len; i++) {
    if (
      !isFinite(a.upper[i]) ||
      !isFinite(a.lower[i]) ||
      !isFinite(areaXAt(a, i)) ||
      (win && !nearWindow(xAt, i, len, win, reach))
    ) {
      flush();
      continue;
    }
    if (!win || reach === 1 || nearWindow(xAt, i, len, win)) {
      if (run.from < 0) run.from = run.idx.length;
      run.to = run.idx.length;
    }
    run.idx.push(i);
  }
  flush();
  let d = "";
  for (const { idx, from, to } of runs) {
    const edge = (band: LineChartData) =>
      idx.map((i) => ({ x: xPixel(areaXAt(a, i)), y: yPixel(band[i]) }));
    d += curvePath(edge(a.upper), curve, { from, to });
    d += reverseCurvePath(edge(a.lower), curve, { from, to });
    d += "Z";
  }
  return d;
}

/**
 * A section's inclusive point range on a series: `startX` / `endX` pick the
 * points inside those x values, else the indices apply.
 */
function sectionIndexRange(
  section: AreaSection,
  s: { x?: LineChartData; data: ArrayLike<number> },
): { start: number; end: number } {
  const last = s.data.length - 1;
  let start = Math.max(0, section.startIndex ?? 0);
  let end = Math.min(last, section.endIndex ?? last);
  if (section.startX != null) {
    const from = toInternalX(section.startX);
    start = 0;
    while (start <= last && !(seriesXAt(s, start) >= from)) start++;
  }
  if (section.endX != null) {
    const to = toInternalX(section.endX);
    end = last;
    while (end >= 0 && !(seriesXAt(s, end) <= to)) end--;
  }
  return { start, end };
}

interface SectionSpan {
  /** Pixel x of the section's two edges. */
  startPx: number;
  endPx: number;
  /** Point range on the referenced series, for a section that has one. */
  range?: { start: number; end: number };
}

/**
 * Where a section sits, or null when it has nothing to draw: an empty or
 * unparseable range, a missing series, or x values wholly off the axis.
 */
function sectionSpan(section: AreaSection): SectionSpan | null {
  if (section.seriesIndex != null) {
    const s = allSeries.value[section.seriesIndex];
    if (!s) return null;
    const range = sectionIndexRange(section, s);
    if (range.start > range.end) return null;
    return {
      startPx: xPixel(seriesXAt(s, range.start)),
      endPx: xPixel(seriesXAt(s, range.end)),
      range,
    };
  }
  // Full height: an index maps through series 0's x values, an x value is
  // used as given and kept on the axis.
  const first = allSeries.value[0];
  const { min, max } = xExtent.value;
  const edge = (
    x: AreaSection["startX"],
    index: number,
  ): { value: number; byX: boolean } =>
    x != null
      ? { value: toInternalX(x), byX: true }
      : { value: first ? seriesXAt(first, index) : index, byX: false };
  const start = edge(section.startX, section.startIndex ?? 0);
  const end = edge(section.endX, section.endIndex ?? maxLen.value - 1);
  if (!isFinite(start.value) || !isFinite(end.value)) return null;
  if ((start.byX && start.value > max) || (end.byX && end.value < min)) {
    return null;
  }
  if (start.byX) start.value = Math.max(min, start.value);
  if (end.byX) end.value = Math.min(max, end.value);
  const startPx = xPixel(start.value);
  const endPx = xPixel(end.value);
  return startPx > endPx ? null : { startPx, endPx };
}

function toSectionPath(
  section: AreaSection,
  span: SectionSpan,
  closed = true,
  py = padding.value.top + innerH.value,
): string {
  // No series: full-height rectangle spanning the range
  if (!span.range || section.seriesIndex == null) {
    const { startPx: sx, endPx: ex } = span;
    return `M${sx},${padding.value.top}L${ex},${padding.value.top}L${ex},${py}L${sx},${py}Z`;
  }
  const s = allSeries.value[section.seriesIndex];
  const { start, end } = span.range;

  // Follow the series line exactly: break at its gaps, and give each run
  // its neighbors just outside the section so a monotone curve keeps the
  // series' tangents at the section edges.
  const curve = seriesCurve(s);
  const ok = (i: number) =>
    i >= 0 &&
    i < s.data.length &&
    isFinite(s.data[i]) &&
    isFinite(seriesXAt(s, i));
  let d = "";
  for (let i = start; i <= end; i++) {
    if (!ok(i)) continue;
    let j = i;
    while (j < end && ok(j + 1)) j++;
    const lo = ok(i - 1) ? i - 1 : i;
    const hi = ok(j + 1) ? j + 1 : j;
    const pts: CurvePoint[] = [];
    for (let k = lo; k <= hi; k++) {
      pts.push({ x: xPixel(seriesXAt(s, k)), y: yPixel(s.data[k]) });
    }
    d += curvePath(pts, curve, { from: i - lo, to: j - lo });
    if (closed) {
      d += `L${pts[j - lo].x},${py}L${pts[i - lo].x},${py}Z`;
    }
    i = j;
  }
  return d;
}

/** Fill/stroke color for an area section (referenced series → grey). */
function sectionColor(sec: AreaSection): string {
  return (
    sec.color ??
    (sec.seriesIndex != null
      ? (allSeries.value[sec.seriesIndex]?.color ?? "currentColor")
      : "#999")
  );
}

// Rendered geometry is cached in computeds rather than called from the
// template: template method calls re-run on every re-render (each
// hover-move frame patches the svg), and rebuilding every path string
// per frame is the expensive part of a large chart's render.

const gradientId = useId();

/** Horizontal gradient for a line colored per point by `colorValue`. */
function seriesGradient(s: ResolvedSeries, colors: (string | undefined)[]) {
  const pts: { x: number; color: string | undefined }[] = [];
  for (let i = 0; i < s.data.length; i++) {
    const xv = seriesXAt(s, i);
    if (!isFinite(s.data[i]) || !isFinite(xv)) continue;
    pts.push({ x: xPixel(xv), color: colors[i] });
  }
  return lineColorGradient(pts, seriesCurve(s));
}

/** Per-series path (and dot points when enabled). */
const seriesRender = computed(() =>
  allSeries.value.flatMap((s, i) => {
    if (isHidden(s.legend)) return [];
    const line = s.line !== false;
    const colors = seriesPointColors.value[i];
    const gradient = line && colors ? seriesGradient(s, colors) : null;
    return [
      {
        s,
        seriesIndex: i,
        path: line ? toPath(s) : "",
        points: s.dots ? toPoints(s, i) : [],
        gradient: gradient && { id: `${gradientId}-${i}`, ...gradient },
      },
    ];
  }),
);

/** Per-area fill path. */
const areaRender = computed(() =>
  allAreas.value.flatMap((a, areaIndex) =>
    isHidden(a.legend) ? [] : [{ a, areaIndex, path: toAreaPath(a) }],
  ),
);

const SECTION_LAYOUT_DEFAULTS: Required<AreaSectionLayout> = {
  // Clears the x tick labels.
  barOffset: 26,
  labelGap: 6,
  rowHeight: 32,
};
/** Estimated glyph width at the default 11px label size; scaled by font size. */
const SECTION_LABEL_CHAR_WIDTH = 7;
const SECTION_LABEL_FONT_SIZE = 11;
const SECTION_LABEL_H_GAP = 16;
/** Gap kept between the last section row and a centered x-axis label. */
const SECTION_X_LABEL_GAP = 8;

function estimateTextWidth(text: string, fontSize: number): number {
  return (
    text.length *
    SECTION_LABEL_CHAR_WIDTH *
    (fontSize / SECTION_LABEL_FONT_SIZE)
  );
}

/** Sections whose label renders below the chart extend their fill down to a bar. */
function hasBelowLabel(sec: AreaSection): boolean {
  return (
    !!(sec.label || sec.description) &&
    sec.legend !== "inline" &&
    sec.legend !== false
  );
}

const sectionLayout = computed<Required<AreaSectionLayout>>(() => ({
  ...SECTION_LAYOUT_DEFAULTS,
  ...props.areaSectionLayout,
}));

const sectionBarY = computed(
  () => padding.value.top + innerH.value + sectionLayout.value.barOffset,
);

/**
 * Per-section fill/line paths, snapped boundary x's, and color. Sections
 * with a below-chart label extend their fill through the x axis to the
 * label bar.
 */
const sectionRender = computed(() => {
  const rendered = [];
  const sections = props.areaSections ?? [];
  for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
    const sec = sections[sectionIndex];
    if (
      sec.seriesIndex != null &&
      isHidden(allSeries.value[sec.seriesIndex]?.legend)
    ) {
      continue;
    }
    const span = sectionSpan(sec);
    if (!span) continue;
    const extended = hasBelowLabel(sec);
    const bottomY = extended
      ? sectionBarY.value
      : padding.value.top + innerH.value;
    rendered.push({
      sec,
      sectionIndex,
      extended,
      bottomY,
      fillPath: toSectionPath(sec, span, true, bottomY),
      linePath: span.range ? toSectionPath(sec, span, false) : "",
      startPx: span.startPx,
      endPx: span.endPx,
      startX: snap(span.startPx),
      endX: snap(span.endPx),
      color: sectionColor(sec),
    });
  }
  return rendered;
});

interface PositionedSectionLabel {
  /** Left edge of the label text. */
  x: number;
  /** Bar extent, clamped to the plot. */
  barX1: number;
  barX2: number;
  labelText: string;
  descText: string;
  textWidth: number;
  row: number;
  barColor: string;
  barWidth: number;
  barOpacity: number;
  labelStyle: ReturnType<typeof resolveLabelStyle>;
  descStyle: ReturnType<typeof resolveLabelStyle>;
}

const sectionLabels = computed<{
  labels: PositionedSectionLabel[];
  extraHeight: number;
}>(() => {
  const sections = props.areaSections;
  if (!sections?.length) return { labels: [], extraHeight: 0 };

  const items: PositionedSectionLabel[] = [];
  const chartLeft = padding.value.left;
  const chartRight = padding.value.left + innerW.value;
  // Walk the rendered sections so a section hidden with its series loses
  // its label and bar along with its fill.
  for (const rendered of sectionRender.value) {
    const { sec, extended, color, startPx, endPx } = rendered;
    if (!extended) continue;
    const labelText = sec.label ?? "";
    const descText = sec.description ?? "";
    // Zoomed past this section entirely: drop its label.
    if (isZoomed.value && (startPx > chartRight || endPx < chartLeft)) continue;
    const barX1 = snap(Math.max(startPx, chartLeft));
    const barX2 = snap(Math.min(endPx, chartRight));
    // Section labels default to the section's data-driven color/weight;
    // user-supplied styles override piece-by-piece.
    const labelStyle = resolveLabelStyle(
      { color, fontWeight: 600, ...sec.inlineLabelStyle },
      { fontSize: SECTION_LABEL_FONT_SIZE },
    );
    const descStyle = resolveLabelStyle(sec.inlineDescriptionStyle, {
      fontSize: SECTION_LABEL_FONT_SIZE,
      fillOpacity: 0.6,
    });
    const textWidth = Math.max(
      estimateTextWidth(labelText, labelStyle.fontSize),
      estimateTextWidth(descText, descStyle.fontSize),
    );
    // Text starts at the section's left edge, pulled in so its right
    // edge stays within the chart.
    const labelRightPad = 8;
    const x = Math.max(
      chartLeft,
      Math.min(startPx, chartRight - textWidth - labelRightPad),
    );
    items.push({
      x,
      barX1,
      barX2,
      labelText,
      descText,
      textWidth,
      row: 0,
      barColor: sec.barColor ?? color,
      barWidth: sec.barWidth ?? 1,
      barOpacity: sec.barOpacity ?? 0.5,
      labelStyle,
      descStyle,
    });
  }

  items.sort((a, b) => a.x - b.x);

  // Greedy collision detection. A left-aligned x-axis label sits at the
  // left of the first row, so it seeds that row's right edge and pushes
  // any section label it would overlap down a row.
  const rowRightEdges: number[] = [];
  if (props.xLabel && props.xLabelAlign !== "center") {
    rowRightEdges.push(
      chartLeft +
        estimateTextWidth(props.xLabel, axisLabelResolved.value.fontSize),
    );
  }
  for (const item of items) {
    let row = 0;
    while (row < rowRightEdges.length) {
      if (item.x >= rowRightEdges[row] + SECTION_LABEL_H_GAP) break;
      row++;
    }
    item.row = row;
    const right = item.x + item.textWidth;
    rowRightEdges[row] = Math.max(rowRightEdges[row] ?? -Infinity, right);
  }

  if (items.length === 0) return { labels: [], extraHeight: 0 };
  const maxRow = Math.max(...items.map((it) => it.row));
  // The bar sits inside the standard bottom padding; the label rows (and
  // a centered x-axis label, which moves beneath them) grow the svg past
  // `height`, less the rows a bottom legend keeps for itself.
  const rowsBottom =
    sectionBarY.value +
    sectionLayout.value.labelGap +
    (maxRow + 1) * sectionLayout.value.rowHeight;
  const xLabelSpace =
    props.xLabel && props.xLabelAlign === "center"
      ? axisLabelResolved.value.fontSize + SECTION_X_LABEL_GAP
      : 0;
  const extraHeight = Math.max(
    0,
    rowsBottom + xLabelSpace - (height.value - footerHeight.value),
  );
  return { labels: items, extraHeight };
});

interface InlineLegendItem {
  label: string;
  color: string;
  type: "series" | "area" | "section" | "scale";
  /** Resolved `stroke-dasharray` of the legend's line sample. */
  dash?: string;
  fillOpacity?: number;
  /** Series only: false for a dots-only series. */
  line?: boolean;
  /** Series only: colored per point, so `color` is the scale's ramp. */
  ramp?: boolean;
  dot?: {
    r: number;
    fill: string;
    opacity?: number;
    stroke?: string;
    shape?: DotShape;
  };
  /** Color-scale legend: title, min, ramp and max laid out in a row. */
  scale?: ColorScaleLegendLayout;
}

function legendTextWidth(text: string): number {
  const { fontSize, fontWeight } = legendResolved.value;
  return textWidthOrEstimate(
    text,
    `${fontWeight ?? 400} ${fontSize}px ${chartFontFamily.value}`,
    fontSize,
  );
}

const rampStops = computed(() =>
  colorRampStops(colorScaleResolved.value?.range),
);

const inlineLegendItems = computed<InlineLegendItem[]>(() => {
  const items: InlineLegendItem[] = [];
  if (!legendShown.value) return items;
  for (const s of allSeries.value) {
    if (!s.legend || s.showInLegend === false) continue;
    // A series colored per point shows the scale's ramp instead.
    const ramp = typeof s.colorValue === "object" && !!colorScaleResolved.value;
    const color = ramp
      ? `url(#${gradientId}-ramp)`
      : (s.color ?? "currentColor");
    items.push({
      label: s.legend,
      color,
      ramp,
      type: "series",
      dash: lineDashArray(s, LEGEND_DASH),
      line: s.line !== false,
      dot: s.dots
        ? {
            r: Math.min(
              uniformPoint(s.dotRadius) ?? (s.strokeWidth ?? 1.5) + 1,
              LEGEND_DOT_MAX_RADIUS,
            ),
            fill: uniformPoint(s.dotFill) ?? color,
            opacity:
              uniformPoint(s.dotOpacity) ?? s.opacity ?? props.lineOpacity,
            stroke: s.dotStroke,
            shape: s.dotShape,
          }
        : undefined,
    });
  }
  for (const a of allAreas.value) {
    if (!a.legend || a.showInLegend === false) continue;
    items.push({
      label: a.legend,
      color: a.color ?? "currentColor",
      type: "area",
      fillOpacity: a.opacity ?? 0.2,
    });
  }
  const scale = colorScaleResolved.value;
  if (scale?.legend) {
    const layout = layoutColorScaleLegend(
      scale.label,
      scale.format(scale.domain[0]),
      scale.format(scale.domain[scale.domain.length - 1]),
      legendTextWidth,
    );
    items.push({
      label: layout.label,
      color: "currentColor",
      type: "scale",
      scale: layout,
    });
  }
  const sections = props.areaSections;
  if (sections) {
    for (const sec of sections) {
      if (sec.legend !== "inline") continue;
      if (!sec.label && !sec.description) continue;
      const label = [sec.label, sec.description].filter(Boolean).join(" ");
      const color = sectionColor(sec);
      items.push({
        label,
        color,
        type: "section",
        fillOpacity: sec.opacity ?? 0.15,
      });
    }
  }
  return items;
});

const inlineLegendLabels = computed(() =>
  inlineLegendItems.value.map((item) =>
    item.scale ? { width: item.scale.width } : item.label,
  ),
);

const totalHeight = computed(
  () => height.value + sectionLabels.value.extraHeight,
);

const sectionLabelBaseY = computed(
  () => sectionBarY.value + sectionLayout.value.labelGap,
);

/** Section labels showing: a left-aligned x-axis label joins their first row. */
const xLabelInSectionRow = computed(
  () =>
    !!props.xLabel &&
    props.xLabelAlign !== "center" &&
    sectionLabels.value.labels.length > 0,
);

const hasExtendedSections = computed(() =>
  sectionRender.value.some((r) => r.extended),
);
const sectionClipId = useId();

/** Values and labels of the y ticks an axis this tall gets. */
function yTicksFor(axisHeight: number): { v: number; label: string }[] {
  const { min, max } = extent.value;
  let values = [min];
  let decimals = 0;
  if (min !== max) {
    values =
      props.yScaleType === "log"
        ? computeLogTickValues({ min, max, ticks: props.yTicks })
        : computeTickValues({
            min,
            max,
            ticks: props.yTicks,
            targetTickCount: axisHeight / 50,
          });
    decimals = tickDecimals(values);
  }
  return values.map((v) => ({
    v,
    label:
      props.yTickFormat !== undefined
        ? formatNumber(v, props.yTickFormat)
        : formatTick(v, decimals),
  }));
}

const yTickItems = computed(() => {
  const isFlat = extent.value.min === extent.value.max;
  return yTicksFor(innerH.value).map(({ v, label }) => ({
    value: label,
    y: snap(isFlat ? padding.value.top + innerH.value / 2 : yPixel(v)),
  }));
});

const yLabelsAbove = computed(() => chartYTickLabelPosition.value === "above");

/** Gap between a y tick label and the grid line under it. */
const Y_LABEL_ABOVE_GAP = 4;
/** Gap between the y tick labels above their lines and the plot. */
const Y_LABEL_PLOT_GAP = 8;
/** Width of a rotated `yLabel` left of those tick labels. */
const Y_AXIS_LABEL_WIDTH = 22;

/**
 * Width of the widest y tick label. Measured for an axis as tall as the
 * whole chart, whose ticks are at least as fine as the plot's: the plot's
 * height follows from its width, which this decides.
 */
const yTickLabelWidth = computed(() => {
  const { fontSize, fontWeight } = tickLabelResolved.value;
  const font = `${fontWeight ?? 400} ${fontSize}px ${chartFontFamily.value}`;
  let widest = 0;
  for (const { label } of yTicksFor(height.value)) {
    widest = Math.max(widest, textWidthOrEstimate(label, font, fontSize));
  }
  return Math.ceil(widest);
});

/** Left padding this chart takes with its y axis drawn. */
const yAxisWidth = computed(() => {
  if (yLabelsAbove.value) {
    const labelWidth = props.yLabel ? Y_AXIS_LABEL_WIDTH : 0;
    return labelWidth + yTickLabelWidth.value + Y_LABEL_PLOT_GAP;
  }
  return props.yLabel
    ? CARTESIAN_LEFT_PADDING.withYLabel
    : CARTESIAN_LEFT_PADDING.plain;
});

/**
 * Left edge of the horizontal lines and the text over the plot: the plot's,
 * or that of the y tick labels above their lines.
 */
const headerLeftX = computed(() =>
  yLabelsAbove.value && showsYAxis.value
    ? padding.value.left - Y_LABEL_PLOT_GAP - yTickLabelWidth.value
    : padding.value.left,
);

/**
 * Format a single x-axis value into its display label. Used by both
 * tick rendering and the tooltip x-label so the two stay in sync. On
 * a date axis, `unit` (when supplied) drives the default formatter's
 * preset choice (year-tick → "year", month-tick → "month-year", etc.);
 * the tooltip path leaves it undefined and gets the ISO default.
 */
function formatXValue(
  v: number,
  i: number,
  unit?: DateTickUnit,
  decimals = 0,
): string {
  const xf = props.xTickFormat;
  if (xIsDate.value) {
    if (typeof xf === "function") {
      return (xf as (v: number, i: number) => string)(v, i);
    }
    return formatDate(v, xf as DateFormat | undefined, tz.value, unit);
  }
  const display = v + xDisplayOffset.value;
  if (xf !== undefined) {
    return typeof xf === "function"
      ? (xf as (v: number, i: number) => string)(display, i)
      : formatNumber(display, xf as NumberFormat);
  }
  if (
    !hasExplicitX.value &&
    props.xLabels &&
    Number.isInteger(v) &&
    v >= 0 &&
    v < props.xLabels.length
  ) {
    return props.xLabels[v];
  }
  return formatTick(display, decimals);
}

const chartFontFamily = useChartFontFamily(() => svgRef.value);

/** Smallest gap kept between neighboring x tick labels. */
const X_TICK_LABEL_GAP = 8;

/**
 * Whether date tick labels fit between their ticks, measured in the
 * tick font. Trusts the density budget where text cannot be measured.
 */
function dateTicksFit(values: number[], unit: DateTickUnit): boolean {
  const { fontSize, fontWeight } = tickLabelResolved.value;
  return tickLabelsFit(values, {
    ...xDomain.value,
    size: innerW.value,
    font: `${fontWeight ?? 400} ${fontSize}px ${chartFontFamily.value}`,
    gap: X_TICK_LABEL_GAP,
    label: (v, i) => formatXValue(v, i, unit),
  });
}

/**
 * Tick positions and the unit they are labeled in on a date axis. Date
 * labels are short ("May 21"), so a date axis budgets a tick per 60px
 * (an 84-day span on a 650px plot gets weekly ticks) and then coarsens
 * until the measured labels fit. Undefined otherwise.
 */
const xDateTicks = computed(() => {
  if (!xIsDate.value) return undefined;
  const { min: xMin, max: xMax } = xDomain.value;
  if (xMin === xMax) return undefined;
  return props.xTicks != null
    ? placedDateTicks(xMin, xMax, props.xTicks)
    : pickDateTicks(xMin, xMax, innerW.value / 60, tz.value, dateTicksFit);
});

/** Date unit the x ticks are labeled in, so other readouts can match. */
const xDateTickUnit = computed(() => xDateTicks.value?.unit);

const xTickItems = computed(() => {
  const { min: xMin, max: xMax } = xDomain.value;
  if (xMin === xMax) return [];
  const isDate = xIsDate.value;
  // `xMin` (display offset) is meaningless on a date axis — every x
  // value already lives in absolute ms.
  const offset = isDate ? 0 : xDisplayOffset.value;
  const len = maxLen.value;
  const targetTickCount = innerW.value / 80;

  let values: number[];
  let unit: DateTickUnit | undefined;
  const picked = xDateTicks.value;
  if (isDate && picked) {
    unit = picked.unit;
    // Run through computeTickValues so the clip-to-range semantics
    // match the numeric path. xMin is already 0, so `ticks` is used
    // directly.
    values = computeTickValues({ min: xMin, max: xMax, ticks: picked.values });
  } else if (
    props.xTicks == null &&
    !hasExplicitX.value &&
    props.xLabels &&
    props.xLabels.length === len
  ) {
    // xLabels fallback: pick evenly-spaced index ticks so every label
    // bucket gets at most one tick. Date mode supersedes xLabels — if
    // both are supplied, only the date axis is used.
    const targetTicks = Math.max(3, Math.floor(targetTickCount));
    const lo = Math.ceil(xMin);
    const hi = Math.floor(xMax);
    const step = Math.max(1, Math.round((hi - lo) / targetTicks));
    values = [];
    for (let i = lo; i <= hi; i += step) values.push(i);
  } else {
    values = computeTickValues({
      min: xMin,
      max: xMax,
      ticks: props.xTicks,
      targetTickCount,
      displayOffset: offset,
    });
  }

  const decimals = isDate ? 0 : tickDecimals(values);
  const leftEdge = padding.value.left;
  const rightEdge = padding.value.left + innerW.value;
  const edgeSnapPx = 1;
  return values.map((v, i) => {
    const x = snap(xPixel(v));
    let anchor: "start" | "middle" | "end" = "middle";
    if (x - leftEdge <= edgeSnapPx) anchor = "start";
    else if (rightEdge - x <= edgeSnapPx) anchor = "end";
    return { value: formatXValue(v, i, unit, decimals), x, anchor };
  });
});

function toCsv(): string {
  return (
    resolveCsvOverride(props.csv) ??
    seriesToCsv(
      allSeries.value.map((s) => ({
        data: s.data,
        label: s.legend,
        x: s.x,
        lower: s.lower,
        upper: s.upper,
      })),
    )
  );
}

/**
 * Sorted union of the x values of every tooltip-visible series: the
 * positions the tooltip can rest on. `hoverIndex` indexes this grid, so
 * series on different x sets each contribute their points instead of
 * the first series deciding where the tooltip may stop. When every
 * series shares one x set this is that set, and the index matches the
 * point index. A chart with no series at all (a stacked area chart)
 * rests on the x values of its tooltip areas instead.
 */
const hoverGrid = computed<number[]>(() => {
  const visible = tooltipSeries.value;
  if (allSeries.value.length === 0) return tooltipAreaXs.value;
  return visible.length === allSeries.value.length
    ? allSeriesXs.value
    : sortedSeriesXs(visible.map((t) => t.series));
});

/** Sorted union of the x values of the areas that show in the tooltip. */
const tooltipAreaXs = computed(() => {
  const xs = new Set<number>();
  for (const a of allAreas.value) {
    if (!isTooltipArea(a)) continue;
    const len = Math.min(a.upper.length, a.lower.length);
    for (let i = 0; i < len; i++) {
      const x = areaXAt(a, i);
      if (isFinite(x)) xs.add(x);
    }
  }
  return Array.from(xs).sort((a, b) => a - b);
});

function isTooltipArea(a: ResolvedArea): boolean {
  return (
    !!(a.tooltipLabel || a.legend) &&
    a.showInTooltip !== false &&
    !isHidden(a.legend)
  );
}

/** Series that take part in the tooltip, with their `allSeries` index. */
const tooltipSeries = computed(() => {
  const out: { series: ResolvedSeries; index: number }[] = [];
  allSeries.value.forEach((series, index) => {
    if (series.showInTooltip === false || isHidden(series.legend)) return;
    out.push({ series, index });
  });
  return out;
});

/** Sorted union of the x positions of every point in `series`. */
function sortedSeriesXs(series: readonly ResolvedSeries[]): number[] {
  const xs = new Set<number>();
  for (const s of series) {
    for (let i = 0; i < s.data.length; i++) {
      const x = seriesXAt(s, i);
      if (isFinite(x)) xs.add(x);
    }
  }
  return Array.from(xs).sort((a, b) => a - b);
}

/** Sorted x positions of every series point, for `snap: true` markers. */
const allSeriesXs = computed(() => sortedSeriesXs(allSeries.value));

/** Indices of the finite entries of `x[0..len)`, sorted by x, and those x values. */
function xOrder(x: LineChartData, len: number) {
  const order: number[] = [];
  for (let i = 0; i < len; i++) {
    if (isFinite(Number(x[i]))) order.push(i);
  }
  order.sort((a, b) => Number(x[a]) - Number(x[b]));
  return { order, xs: order.map((i) => Number(x[i])) };
}

/**
 * Per series with explicit x values, its point indices ordered by x and
 * those x values, so the nearest point to an x is a binary search.
 * Index-x series need no table: the nearest point is the rounded x.
 */
const seriesXOrder = computed(() =>
  allSeries.value.map((s) => (s.x ? xOrder(s.x, s.data.length) : null)),
);

const areaXOrder = computed(() =>
  allAreas.value.map((a) =>
    a.x ? xOrder(a.x, Math.min(a.upper.length, a.lower.length)) : null,
  ),
);

/** Nearest of `len` points to `targetX`: rounded x without an x table. */
function nearestIndex(
  sorted: { order: number[]; xs: number[] } | null,
  len: number,
  targetX: number,
): number | null {
  if (len === 0) return null;
  if (!sorted) return Math.min(len - 1, Math.max(0, Math.round(targetX)));
  const k = nearestSortedIndex(sorted.xs, targetX);
  return k === null ? null : sorted.order[k];
}

/** Index of the point in series `si` closest to a data-space x. */
function nearestSeriesIndex(si: number, targetX: number): number | null {
  return nearestIndex(
    seriesXOrder.value[si],
    allSeries.value[si].data.length,
    targetX,
  );
}

/** Index of the grid position closest to a data-space x. */
function nearestGridIndex(targetX: number): number | null {
  return nearestSortedIndex(hoverGrid.value, targetX);
}

/** Data-space x of the hovered grid position. */
const hoverDataX = computed(() => {
  const idx = hoverIndex.value;
  if (idx === null) return null;
  return hoverGrid.value[idx] ?? null;
});

const hoverX = computed(() =>
  hoverDataX.value === null ? 0 : xPixel(hoverDataX.value),
);

/** Whether a pixel x falls inside the plot (hover marks can sit past a zoom window). */
function inPlotX(px: number): boolean {
  return (
    px >= padding.value.left - 0.5 &&
    px <= padding.value.left + innerW.value + 0.5
  );
}

function inPlotY(py: number): boolean {
  return (
    py >= padding.value.top - 0.5 &&
    py <= padding.value.top + innerH.value + 0.5
  );
}

/** Hover dot radius on a series without larger dots of its own. */
const HOVER_DOT_RADIUS = 4;

/** Dot fills that paint nothing, which would leave a hover dot invisible. */
const UNPAINTED_FILLS = new Set(["none", "transparent"]);

/**
 * Nearest point per tooltip-visible series at the hovered x, feeding
 * both the hover dots and the tooltip values.
 */
const hoverPoints = computed(() => {
  const targetX = hoverDataX.value;
  if (targetX === null) return [];
  const out: {
    seriesIndex: number;
    color: string;
    label?: string;
    value: number;
    lower?: number;
    upper?: number;
    colorValue?: number;
    x: number;
    y: number;
    r: number;
    /** Hover dot fill: the dot's own fill, or `color` on a hollow dot. */
    fill: string;
    /** Path of a non-circular `dotShape`; a circle has none. */
    d?: string;
  }[] = [];
  for (const { series: s, index: i } of tooltipSeries.value) {
    const nIdx = nearestSeriesIndex(i, targetX);
    const value = nIdx !== null ? Number(s.data[nIdx]) : NaN;
    const finite = isFinite(value);
    const lower = nIdx !== null && s.lower ? Number(s.lower[nIdx]) : NaN;
    const upper = nIdx !== null && s.upper ? Number(s.upper[nIdx]) : NaN;
    const hasBounds = isFinite(lower) && isFinite(upper);
    const cv = s.colorValue;
    const colorValue =
      cv === undefined || !colorScaleResolved.value
        ? NaN
        : typeof cv === "number"
          ? cv
          : nIdx !== null
            ? Number(cv[nIdx])
            : NaN;
    const x = finite ? xPixel(seriesXAt(s, nIdx!)) : NaN;
    const y = finite ? yPixel(value) : NaN;
    const color =
      (nIdx !== null && finite ? scaleColorAt(s, nIdx) : undefined) ??
      s.color ??
      "currentColor";
    // The outline rings the series' own dot when that is the larger one.
    let r = HOVER_DOT_RADIUS;
    let fill = color;
    if (s.dots && finite) {
      const point = [s.dotRadius, s.dotFill].some(isPointFn)
        ? pointContext(s, i, nIdx!)
        : undefined;
      r = Math.max(r, dotRadiusAt(s, nIdx!, point) + 1);
      // A stroked dot is hollow: its fill is an interior, not its color.
      const dotFill = s.dotStroke
        ? undefined
        : atPoint(s.dotFill, nIdx!, point);
      if (dotFill && !UNPAINTED_FILLS.has(dotFill)) fill = dotFill;
    }
    out.push({
      seriesIndex: i,
      color,
      colorValue: isFinite(colorValue) ? colorValue : undefined,
      label: s.tooltipLabel || s.legend || undefined,
      value,
      lower: hasBounds ? Math.min(lower, upper) : undefined,
      upper: hasBounds ? Math.max(lower, upper) : undefined,
      x,
      y,
      r,
      fill,
      d: s.dots && finite ? dotShapePath(s.dotShape, x, y, r) : undefined,
    });
  }
  return out;
});

/**
 * Top-level intervals belonging to the hovered position: those whose
 * nearest grid position is the hovered one, so an interval between two
 * data x values still shows up.
 */
const hoverIntervals = computed<ChartTooltipInterval[]>(() => {
  const idx = hoverIndex.value;
  if (idx === null) return [];
  const out: ChartTooltipInterval[] = [];
  for (const iv of topIntervals.value) {
    if (nearestGridIndex(iv.x) !== idx) continue;
    out.push({
      lower: Math.min(iv.lower, iv.upper),
      upper: Math.max(iv.lower, iv.upper),
      value: iv.value,
      color: resolveIntervalStyle(iv, props.intervalStyle, intervalColor(iv))
        .color,
      label: iv.label,
    });
  }
  return out;
});

/** Named areas covering the hovered x, as ranges for the default tooltip. */
const hoverAreas = computed<ChartTooltipInterval[]>(() => {
  const targetX = hoverDataX.value;
  if (targetX === null) return [];
  const out: ChartTooltipInterval[] = [];
  allAreas.value.forEach((a, ai) => {
    if (!isTooltipArea(a)) return;
    const label = a.tooltipLabel || a.legend;
    const len = Math.min(a.upper.length, a.lower.length);
    const sorted = areaXOrder.value[ai];
    // Unlike series, an area shows nothing outside the x span it covers.
    const [first, last] = sorted
      ? [sorted.xs[0], sorted.xs[sorted.xs.length - 1]]
      : [-0.5, len - 0.5];
    if (!(targetX >= first && targetX <= last)) return;
    const i = nearestIndex(sorted, len, targetX);
    if (i === null) return;
    const lower = Number(a.lower[i]);
    const upper = Number(a.upper[i]);
    if (!isFinite(lower) || !isFinite(upper)) return;
    const value = a.value ? Number(a.value[i]) : undefined;
    if (value !== undefined && !isFinite(value)) return;
    out.push({
      lower: Math.min(lower, upper),
      upper: Math.max(lower, upper),
      value,
      color: a.color ?? "currentColor",
      label,
    });
  });
  return out;
});

const hoverDots = computed(() =>
  hoverPoints.value.filter(
    (p) => isFinite(p.value) && inPlotX(p.x) && inPlotY(p.y),
  ),
);

const hoverSlotProps = computed(() => {
  const idx = hoverIndex.value;
  const targetX = hoverDataX.value;
  if (idx === null || targetX === null) return null;
  const values: ChartTooltipValue[] = hoverPoints.value.map((p) => ({
    value: p.value,
    color: p.color,
    seriesIndex: p.seriesIndex,
    label: p.label,
    lower: p.lower,
    upper: p.upper,
    colorValue: p.colorValue,
  }));
  // Single source of truth for label dispatch: same as the x-axis ticks.
  const xLabel = formatXValue(targetX, idx);
  return {
    index: idx,
    xLabel,
    title:
      xLabel && props.tooltipTitle ? props.tooltipTitle(xLabel, idx) : xLabel,
    values,
    areas: hoverAreas.value,
    intervals: hoverIntervals.value,
    data: props.tooltipData?.[idx] ?? null,
    format: formatTooltipValue,
  };
});

function projectAnnotation(
  x: number,
  y: number,
): { x: number; y: number } | null {
  if (!isFinite(x) || !isFinite(y)) return null;
  const internalX = x - xDisplayOffset.value;
  if (isZoomed.value) {
    const { min, max } = xDomain.value;
    if (internalX < min || internalX > max) return null;
    if (y < extent.value.min || y > extent.value.max) return null;
  }
  return { x: xPixel(internalX), y: yPixel(y) };
}

/**
 * Pixel position for an interval endpoint. Unlike annotations, nothing
 * is dropped while zoomed: the whiskers sit inside the plot clip, so a
 * range crossing the window edge is cut rather than hidden.
 */
function projectInterval(
  iv: ChartInterval,
  value: number,
): { x: number; y: number } | null {
  if (!isFinite(iv.x) || !isFinite(value)) return null;
  return { x: xPixel(iv.x), y: yPixel(value) };
}

function indexFromPointer(clientX: number): number | null {
  // The svg's box, not the wrapper's: expanded, the wrapper pads the svg.
  const rect = svgRef.value?.getBoundingClientRect();
  if (!rect) return null;
  const { min: xMin, max: xMax } = xDomain.value;
  const range = xMax - xMin || 1;
  const mouseX = clientX - rect.left;
  const targetX = xMin + ((mouseX - padding.value.left) / innerW.value) * range;
  return nearestGridIndex(targetX);
}

const markersHaveLabels = computed(() =>
  (props.markers ?? []).some((m) => m.label),
);

/** Tallest labeled-marker label (font size or pill ascent); sizes the reserved top room. */
const maxMarkerLabelHeight = computed(() => {
  let max = 0;
  for (const m of props.markers ?? []) {
    if (!m.label) continue;
    const fontSize = m.labelStyle?.fontSize ?? MARKER_LABEL_FONT_SIZE;
    const { ascent } = markerLabelBox(fontSize, markerPillPadding(m));
    max = Math.max(max, fontSize, ascent);
  }
  return max;
});

/**
 * How far right a marker label may reach. The menu trigger sits over the
 * top-right corner, so a label row that high stops short of it, and a label
 * that would run under the trigger flips to the other side of its line.
 * Expanded, the toolbar is above the chart instead.
 */
const markerLabelRight = computed(() => {
  const plotRight = padding.value.left + innerW.value;
  if (!props.menu || menuItems.value.length === 0 || isFullscreen.value) {
    return plotRight;
  }
  const rowTop =
    padding.value.top - props.markerLabelGap - maxMarkerLabelHeight.value;
  if (rowTop >= MENU_CORNER.height) return plotRight;
  const reserved = MENU_CORNER.width + (isZoomed.value ? ZOOM_RESET_WIDTH : 0);
  return Math.min(plotRight, width.value - reserved);
});

/** Extra top room is reserved when any marker has a label, so the
 * row-0 label sits `markerLabelGap` px above the top of the line
 * without clipping the svg edge, and for a y tick label above a line at
 * the top of the plot. */
const plotPadding = computed<ChartPadding | undefined>(() => {
  const cp = props.chartPadding;
  const markerRoom = markersHaveLabels.value
    ? props.markerLabelGap + maxMarkerLabelHeight.value
    : 0;
  const tickRoom = yLabelsAbove.value
    ? tickLabelResolved.value.fontSize + 2
    : 0;
  const room = Math.max(markerRoom, tickRoom);
  if (room === 0) return cp;
  const base =
    typeof cp === "number"
      ? { top: cp, right: cp, bottom: cp, left: cp }
      : { ...(cp ?? {}) };
  return {
    ...base,
    top: (base.top ?? 0) + room,
  };
});

const {
  containerRef,
  widthProbeRef,
  svgRef,
  width,
  height,
  padding,
  verticalPadding,
  legendY,
  footerHeight,
  subtitleLines,
  noteLines,
  inlineLegendLayout,
  innerW,
  innerH,
  bounds,
  textBounds,
  hoverIndex,
  tooltipRef,
  tooltipPos,
  overlayHandlers,
  showTooltipAt,
  hideTooltip,
  brushRect,
  menuItems,
  hasMenuItems,
  menuAnnouncement,
  downloadLinkText,
  csvHref,
  downloadButtonText,
  triggerCsvDownload,
  menuFilename,
  isFullscreen,
  isExportSized,
  drawnSize,
  fullscreenStyle,
  fullscreenHost,
  exitFullscreen,
} = useChartFoundation({
  width: () => props.width,
  height: () => props.height,
  title: () => shownTitle.value,
  titleStyle: () => chartTitleStyle.value,
  subtitle: () => shownSubtitle.value,
  subtitleStyle: () => chartSubtitleStyle.value,
  note: () => shownNote.value,
  noteStyle: () => chartNoteStyle.value,
  fontFamily: () => chartFontFamily.value,
  xLabel: () => props.xLabel,
  yLabel: () => shownYLabel.value,
  debounce: () => props.debounce,
  menu: () => props.menu,
  tooltipTrigger: () => chartTooltipTrigger.value,
  tooltipClamp: () => props.tooltipClamp,
  filename: () => props.filename,
  menuItems: () => props.menuItems,
  downloadLink: () => props.downloadLink,
  downloadButton: () => props.downloadButton,
  fullscreenTarget: () => props.fullscreenTarget,
  fullscreen: () => props.fullscreen,
  onFullscreenChange: (expanded) => {
    partVisibility.expanded.value = expanded;
    emit("update:fullscreen", expanded);
  },
  prepareExport: partVisibility.showForExport,
  chartPadding: () => plotPadding.value,
  leftPadding: () => {
    if (!isFacet.value) return yAxisWidth.value;
    return showsYAxis.value ? facetGroup!.yAxisWidth.value : FACET_LEFT_PADDING;
  },
  minVerticalPadding: () =>
    isFacet.value ? facetGroup!.verticalPadding.value : undefined,
  inlineLegendLabels: () => inlineLegendLabels.value,
  legendPosition: () => props.legendPosition,
  legendLayout: () => props.legendLayout,
  hasTooltipSlot: () => hasTooltipSlot.value,
  getCsv: toCsv,
  pointerToIndex: indexFromPointer,
  onHover: (payload) => emit("hover", payload),
  extraBelowHeight: () => sectionLabels.value.extraHeight,
  zoom: {
    mode: () => (props.zoom ? { axis: "x", box: props.zoom === true } : null),
    onSelect: onZoomSelect,
    onReset: resetZoom,
  },
});

facetGroup?.register({
  xExtent: () => shiftExtent(ownXExtent.value, xDisplayOffset.value),
  yExtent: () => ownYExtent.value,
  visibleYExtent: () => ownVisibleYExtent.value,
  hasDateX: () => resolvedXAxis.value.isDate,
  yAxisWidth: () => yAxisWidth.value,
  verticalPadding: () => (isFullscreen.value ? null : verticalPadding.value),
});

const positionedLegendItems = computed(() =>
  positionLegendItems(
    inlineLegendItems.value,
    inlineLegendLayout.value.positions,
    headerLeftX.value,
    legendY.value,
  ),
);

/** Items that stand for a toggleable, highlightable mark. */
function isMarkItem(item: InlineLegendItem): boolean {
  return item.type !== "section" && item.type !== "scale";
}

function legendItemHidden(item: InlineLegendItem): boolean {
  return isMarkItem(item) && isHidden(item.label);
}

/**
 * Svg hover targets behind the legend items; with `legendToggle` the
 * overlay buttons report hover instead.
 */
function legendHoverable(item: InlineLegendItem): boolean {
  return legendHitTargets.value && isMarkItem(item);
}

function onLegendEnter(item: InlineLegendItem) {
  if (legendHoverable(item)) setHighlight(item.label);
}

function onLegendClick(item: InlineLegendItem) {
  if (legendHoverable(item)) emit("legendClick", item.label);
}

/** A toggle button click: toggle that mark, or isolate it. */
function onLegendToggle(label: string) {
  emit("legendClick", label);
  if (props.legendToggle === "isolate") {
    isolateLegend(
      label,
      legendToggleItems.value.map((item) => item.label),
    );
  } else {
    toggleLegend(label);
  }
}

function onLegendLeave(item: InlineLegendItem) {
  if (legendHoverable(item)) setHighlight(null);
}

const legendToggleItems = computed(() =>
  positionedLegendItems.value.filter(isMarkItem),
);

const MARKER_LABEL_FONT_SIZE = 12;
/** The menu trigger's corner of the chart: its 28px button and inset. */
const MENU_CORNER = { width: 44, height: 40 };
/** The zoom reset button, which sits beside the trigger. */
const ZOOM_RESET_WIDTH = 32;
/** Vertical gap between stacked label rows. */
const MARKER_LABEL_ROW_GAP = 3;
/** Gap between a dragged marker's value readout and the line / x axis. */
const MARKER_VALUE_GAP = 4;
/** Height of the invisible drag strip under a draggable marker's label. */
const MARKER_LABEL_CLEARANCE = 8;

/**
 * Width of a marker label: measured in the chart's font when a canvas is
 * available, else estimated from the character count.
 */
function markerTextWidth(
  text: string,
  fontSize: number,
  fontWeight: string | number = 600,
): number {
  return textWidthOrEstimate(
    text,
    `${fontWeight} ${fontSize}px ${chartFontFamily.value}`,
    fontSize,
  );
}

/** The current x shown above the x axis while a marker is dragged. */
interface MarkerReadout {
  text: string;
  x: number;
  anchor: "start" | "end";
  fontSize: number;
  fontWeight: number | string;
  fill: string;
  outlineColor: string;
  outlineWidth: number;
  blendMode?: BlendMode;
}

interface RenderedMarker {
  index: number;
  internalX: number;
  px: number;
  color: string;
  strokeWidth: number;
  dash?: string;
  outline: boolean;
  outlineColor: string;
  outlineWidth: number;
  label?: string;
  labelX: number;
  labelY: number;
  anchor: "start" | "end";
  labelFontSize: number;
  labelFontWeight: number | string;
  labelFill: string;
  labelOutlineColor: string;
  labelOutlineWidth: number;
  /** Pill fill behind the label, when `labelBackground` is set. */
  labelBg?: string;
  labelBgPath?: string;
  /** Top of the marker line: the plot top, or the label's bottom edge. */
  lineTop: number;
  /** Present only while this marker is dragged (`showValueOnDrag`). */
  readout?: MarkerReadout;
  draggable: boolean;
  hitTop: number;
  /**
   * Drag strip under the label, so a press that lands just below it moves
   * the marker and does not start a zoom. Absent where it would cover a
   * label stacked beneath.
   */
  clearance?: { x: number; y: number; width: number };
  ariaLabel: string;
  ariaMin: number;
  ariaMax: number;
  ariaNow: number;
  ariaText: string;
}

const markerDragState = ref<{ index: number; x: number } | null>(null);

const renderedMarkers = computed<RenderedMarker[]>(() => {
  const ms = props.markers ?? [];
  if (ms.length === 0) return [];
  const { min, max } = xExtent.value;
  const view = xDomain.value;
  const drag = markerDragState.value;
  const off = xIsDate.value ? 0 : xDisplayOffset.value;
  const out: RenderedMarker[] = [];
  const labeled: {
    r: RenderedMarker;
    pad: { x: number; y: number } | null;
    box: { ascent: number; descent: number };
    width: number;
    left: number;
  }[] = [];
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    let xv = drag?.index === i ? drag.x : toInternalX(m.x);
    if (!isFinite(xv)) continue;
    xv = Math.min(max, Math.max(min, xv));
    const bounds = markerBounds(m);
    // Markers outside a zoom window are hidden, not pinned to its edge.
    if (xv < view.min || xv > view.max) continue;
    const style = resolveLabelStyle(m.labelStyle, {
      fontSize: MARKER_LABEL_FONT_SIZE,
    });
    const color = m.color ?? "#999";
    const labelBg =
      m.labelBackground === true ? color : m.labelBackground || undefined;
    const xText = formatXValue(xv, 0, xDateTickUnit.value);
    let readout: MarkerReadout | undefined;
    if (m.showValueOnDrag !== false && drag?.index === i) {
      const valueStyle = resolveLabelStyle(m.valueStyle, {
        fontSize: style.fontSize,
      });
      readout = {
        text: m.valueFormat ? m.valueFormat(markerEmitX(xv)) : xText,
        x: 0,
        anchor: "start",
        fontSize: valueStyle.fontSize,
        fontWeight: valueStyle.fontWeight ?? 400,
        fill: valueStyle.fill,
        outlineColor:
          m.valueOutlineColor ??
          m.labelOutlineColor ??
          "var(--color-bg-0, #fff)",
        outlineWidth: m.valueOutlineWidth ?? 3,
        blendMode: m.valueBlendMode,
      };
    }
    const r: RenderedMarker = {
      index: i,
      internalX: xv,
      px: xPixel(xv),
      color,
      strokeWidth: m.strokeWidth ?? 1.5,
      dash: markerDashArray(m),
      outline: m.outline === true,
      outlineColor: m.outlineColor ?? "var(--color-bg-0, #fff)",
      outlineWidth: m.outlineWidth ?? 4,
      label: m.label,
      labelX: 0,
      labelY: 0,
      anchor: "start",
      labelFontSize: style.fontSize,
      labelFontWeight: style.fontWeight ?? 600,
      labelFill:
        labelBg && !m.labelStyle?.color
          ? pickContrastColor(labelBg)
          : style.fill,
      labelOutlineColor: m.labelOutlineColor ?? "var(--color-bg-0, #fff)",
      labelOutlineWidth: m.labelOutlineWidth ?? (labelBg ? 0 : 3),
      labelBg,
      lineTop: padding.value.top,
      readout,
      draggable: m.draggable !== false,
      hitTop: padding.value.top,
      ariaLabel: m.label ?? `Marker ${i + 1}`,
      ariaMin: Math.max(min, bounds.min) + off,
      ariaMax: Math.min(max, bounds.max) + off,
      ariaNow: xv + off,
      ariaText: m.valueFormat ? m.valueFormat(markerEmitX(xv)) : xText,
    };
    out.push(r);
    if (m.label) {
      const pad = labelBg ? markerPillPadding(m) : null;
      const width =
        markerTextWidth(m.label, r.labelFontSize, r.labelFontWeight) +
        (pad ? 2 * pad.x : 0);
      const box = markerLabelBox(style.fontSize, pad);
      labeled.push({ r, pad, box, width, left: 0 });
    }
  }
  const placements = layoutMarkerLabels(
    labeled.map(({ r, width }) => ({ x: r.px, width })),
    { left: padding.value.left, right: markerLabelRight.value },
  );
  // Rows are spaced to the tallest label box so stacked labels clear each other.
  let rowHeight = 0;
  for (const { box } of labeled) {
    rowHeight = Math.max(rowHeight, box.ascent + box.descent);
  }
  rowHeight += MARKER_LABEL_ROW_GAP;
  labeled.forEach((item, j) => {
    const { r, pad, box, width } = item;
    const p = placements[j];
    const dir = p.anchor === "start" ? 1 : -1;
    r.anchor = p.anchor;
    // Flush with the line's outer edge, not its center, so the text (or
    // pill) does not read as offset from a thick line.
    const edge = p.x - dir * (r.strokeWidth / 2);
    item.left = dir === 1 ? edge : edge - width;
    r.labelX = pad ? edge + dir * pad.x : edge;
    r.labelY = padding.value.top - props.markerLabelGap + p.row * rowHeight;
    r.hitTop = Math.min(r.labelY - box.ascent, padding.value.top);
    const bottom = r.labelY + box.descent;
    // A pill always meets its line; a plain label keeps the gap above the
    // plot unless a lower row has pushed it inside, where the line then
    // starts under the text instead of poking out above it.
    r.lineTop = pad ? bottom : Math.max(padding.value.top, bottom);
    if (pad) {
      r.labelBgPath = markerPillPath(
        edge,
        r.labelY - box.ascent,
        bottom,
        width,
        dir,
      );
    }
  });
  for (const { r, box, width, left } of labeled) {
    if (!r.draggable) continue;
    // Of labels stacked over the same span, only the lowest has room.
    let hasLabelBelow = false;
    for (const other of labeled) {
      if (
        other.r.labelY > r.labelY &&
        other.left < left + width &&
        other.left + other.width > left
      ) {
        hasLabelBelow = true;
        break;
      }
    }
    if (!hasLabelBelow) {
      r.clearance = { x: left, y: r.labelY + box.descent, width };
    }
  }
  // The drag readout sits just above the x axis, on the label's side of
  // the line (or whichever side fits for an unlabeled marker).
  const right = padding.value.left + innerW.value;
  for (const r of out) {
    const v = r.readout;
    if (!v) continue;
    const flip = r.label
      ? r.anchor === "end"
      : r.px +
          MARKER_VALUE_GAP +
          markerTextWidth(v.text, v.fontSize, v.fontWeight) >
        right;
    v.anchor = flip ? "end" : "start";
    v.x = r.px + (flip ? -1 : 1) * MARKER_VALUE_GAP;
  }
  return out;
});

let markerDragCleanup: (() => void) | null = null;
onBeforeUnmount(() => markerDragCleanup?.());

/** Convert a pointer clientX to the chart's internal x coordinate. */
function markerPointerX(clientX: number): number {
  const rect = svgRef.value?.getBoundingClientRect();
  const left = rect?.left ?? 0;
  const { min, max } = xDomain.value;
  const range = max - min || 1;
  return (
    min + ((clientX - left - padding.value.left) / (innerW.value || 1)) * range
  );
}

/** The marker's own `min` / `max` in internal x; infinite where unset. */
function markerBounds(m: ChartMarker): { min: number; max: number } {
  const bound = (value: ChartMarker["min"], fallback: number) => {
    if (value == null) return fallback;
    const x = toInternalX(value);
    return isFinite(x) ? x : fallback;
  };
  return { min: bound(m.min, -Infinity), max: bound(m.max, Infinity) };
}

/** Clamp to the visible x range, and to `m`'s own bounds when given. */
function clampMarkerX(xv: number, m?: ChartMarker): number {
  const domain = xDomain.value;
  const own = m ? markerBounds(m) : { min: -Infinity, max: Infinity };
  const min = Math.max(domain.min, own.min);
  const max = Math.min(domain.max, own.max);
  return Math.min(max, Math.max(min, xv));
}

/**
 * Origin a numeric `snap` step counts from: the first date on a date
 * axis, else the axis origin (so steps land on display multiples).
 */
function markerSnapOrigin(): number {
  if (!xIsDate.value) return -xDisplayOffset.value;
  return xDataExtent.value?.min ?? xExtent.value.min;
}

/**
 * Snap an internal x to the marker's grid. With `dir` set, move to the
 * next grid position in that direction instead of the nearest one.
 */
/** Slack for float error when counting snap steps up to a bound. */
const SNAP_EPSILON = 1e-9;

function snapMarkerX(m: ChartMarker, xv: number, dir: -1 | 0 | 1 = 0): number {
  const snap = m.snap;
  if (!snap) return xv;
  const bounds = markerBounds(m);
  if (typeof snap === "number") {
    if (!(snap > 0)) return xv;
    const origin = markerSnapOrigin();
    // Stay on the steps inside the marker's own bounds: clamping a step
    // to a bound would leave the marker between steps.
    const stepOf = (x: number) => (x - origin) / snap;
    const lowest = Math.ceil(stepOf(bounds.min) - SNAP_EPSILON);
    const highest = Math.floor(stepOf(bounds.max) + SNAP_EPSILON);
    if (lowest > highest) return clampMarkerX(xv, m);
    const n = Math.round(stepOf(xv)) + dir;
    return clampMarkerX(origin + Math.min(highest, Math.max(lowest, n)) * snap);
  }
  const grid = allSeriesXs.value;
  const nearest = nearestSortedIndex(grid, xv);
  if (nearest === null) return xv;
  let idx = Math.min(grid.length - 1, Math.max(0, nearest + dir));
  while (idx > 0 && grid[idx] > bounds.max) idx--;
  while (idx < grid.length - 1 && grid[idx] < bounds.min) idx++;
  // No series x inside the bounds: fall back to the bounds themselves.
  return clampMarkerX(grid[idx], m);
}

/** Internal x converted back to the marker's own coordinate space. */
function markerEmitX(internalX: number): number | Date {
  return xIsDate.value ? new Date(internalX) : internalX + xDisplayOffset.value;
}

function emitMarkerUpdate(index: number, internalX: number, final: boolean) {
  const ms = props.markers ?? [];
  if (!ms[index]) return;
  const updated = ms.map((m, i) =>
    i === index ? { ...m, x: markerEmitX(internalX) } : m,
  );
  emit("update:markers", updated);
  const payload: ChartMarkerDragPayload = {
    index,
    x: updated[index].x as number | Date,
    marker: updated[index],
  };
  if (final) emit("markerDragEnd", payload);
  else emit("markerDrag", payload);
}

// The marker hit lines sit over the overlay, so hovering a marker's x used
// to leave the overlay and hide the tooltip. Both surfaces share the hover
// handlers, crossing between them is not a leave, and a drag hides the
// tooltip until the pointer moves again after the drop.
const isHoverSurface = (target: EventTarget | null) =>
  target instanceof Element &&
  target.classList.contains("line-chart-hover-surface");
const hoverHandlers = {
  mousemove: (e: MouseEvent) => {
    if (!markerDragState.value) overlayHandlers.mousemove(e);
  },
  mouseleave: (e: MouseEvent) => {
    if (!isHoverSurface(e.relatedTarget)) overlayHandlers.mouseleave();
  },
  click: overlayHandlers.click,
};
const plotHandlers = { ...overlayHandlers, ...hoverHandlers };

// ─── Keyboard access to the tooltip ─────────────────────────────────────
//
// The plot overlay is one tab stop, exposed as a slider over the tooltip's
// x positions: the arrow keys step the tooltip from one to the next, and
// its text is the slider's value, so a screen reader reads each point.

/** The tooltip is following the keyboard, not the pointer. */
const keyboardTooltip = ref(false);
/** The grid position the keyboard last rested on. */
const keyboardIndex = ref<number | null>(null);
const keyboardTooltipText = ref("");

/** First and last grid positions inside the visible x range. */
const keyboardRange = computed(() => {
  const grid = hoverGrid.value;
  const { min, max } = xDomain.value;
  let first = 0;
  let last = grid.length - 1;
  while (first < last && grid[first] < min) first++;
  while (last > first && grid[last] > max) last--;
  return { first, last };
});

const keyboardNow = computed(() => {
  const { first, last } = keyboardRange.value;
  // While the pointer has the tooltip, the next key carries on from it.
  const index = keyboardTooltip.value
    ? keyboardIndex.value
    : (hoverIndex.value ?? keyboardIndex.value);
  if (index === null) return first;
  return Math.min(last, Math.max(first, index));
});

const keyboardValueText = computed(() => {
  if (keyboardTooltip.value && keyboardTooltipText.value) {
    return keyboardTooltipText.value;
  }
  const x = hoverGrid.value[keyboardNow.value];
  return x === undefined ? "" : formatXValue(x, keyboardNow.value);
});

function showKeyboardTooltip(index: number) {
  const svg = svgRef.value;
  const x = hoverGrid.value[index];
  if (!svg || x === undefined) return;
  const rect = svg.getBoundingClientRect();
  keyboardIndex.value = index;
  keyboardTooltip.value = true;
  showTooltipAt(
    index,
    rect.left + xPixel(x),
    rect.top + padding.value.top + innerH.value / 2,
  );
}

function isKeyboardFocus(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  try {
    return target.matches(":focus-visible");
  } catch {
    return true;
  }
}

function onPlotFocus(e: FocusEvent) {
  // A click focuses the overlay too; the pointer already has the tooltip.
  if (isKeyboardFocus(e.target)) showKeyboardTooltip(keyboardNow.value);
}

function onPlotBlur() {
  if (keyboardTooltip.value) hideTooltip();
  keyboardTooltip.value = false;
}

function onPlotKeydown(e: KeyboardEvent) {
  const { first, last } = keyboardRange.value;
  if (last < first) return;
  const current = keyboardNow.value;
  const paging = e.key === "PageUp" || e.key === "PageDown";
  const steps = e.shiftKey || paging ? KEYBOARD_PAGE_STEPS : 1;
  let next: number;
  if (e.key === "Home") next = first;
  else if (e.key === "End") next = last;
  else if (
    e.key === "ArrowRight" ||
    e.key === "ArrowUp" ||
    e.key === "PageUp"
  ) {
    next = current + steps;
  } else if (e.key === "ArrowLeft" || e.key === "ArrowDown" || paging) {
    next = current - steps;
  } else return;
  e.preventDefault();
  showKeyboardTooltip(Math.min(last, Math.max(first, next)));
}

// The pointer taking over, or Escape, ends keyboard mode.
watch(hoverIndex, (index) => {
  if (index === null || index !== keyboardIndex.value) {
    keyboardTooltip.value = false;
  }
});

// The slider's value text is the tooltip as rendered, so it covers a
// custom tooltip slot as well as the default content.
watch(
  [keyboardTooltip, hoverIndex, tooltipPos],
  () => {
    const el = tooltipRef.value;
    if (!keyboardTooltip.value || !el) return;
    keyboardTooltipText.value = (el.innerText ?? el.textContent ?? "")
      .replace(/\s*\n\s*/g, ", ")
      .replace(/\s+/g, " ")
      .trim();
  },
  { flush: "post" },
);

/** Keyboard stops inside the `<svg>`, which an `img` role would hide. */
const hasKeyboardStops = computed(
  () =>
    hasTooltipSlot.value ||
    (props.markers ?? []).some((m) => m.draggable !== false),
);
const svgRole = computed(() =>
  props.role === undefined && hasKeyboardStops.value && chartRole.value
    ? "figure"
    : chartRole.value,
);

function onMarkerPointerDown(index: number, e: PointerEvent) {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  const m = (props.markers ?? [])[index];
  if (!m || m.draggable === false) return;
  e.preventDefault();
  e.stopPropagation();
  if (hoverIndex.value !== null) overlayHandlers.mouseleave();
  try {
    (e.currentTarget as Element | null)?.setPointerCapture?.(e.pointerId);
  } catch {
    // synthetic events (tests) can carry an inactive pointerId
  }
  const start = clampMarkerX(toInternalX(m.x));
  // Keep the grab point fixed under the pointer instead of snapping the
  // line to the pointer x (the hit strip is wider than the line).
  const grabOffset = start - markerPointerX(e.clientX);
  // Chrome ignores touch-action on SVG descendants, so once a finger
  // moves it starts a page scroll and fires pointercancel, ending the
  // drag. Cancelling touchmove keeps the gesture ours.
  const blockScroll = (ev: TouchEvent) => ev.preventDefault();
  const cleanup = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("touchmove", blockScroll);
    markerDragCleanup = null;
  };
  const pointerTarget = (ev: PointerEvent) =>
    snapMarkerX(m, clampMarkerX(markerPointerX(ev.clientX) + grabOffset, m));
  const move = (ev: PointerEvent) => {
    const xv = pointerTarget(ev);
    markerDragState.value = { index, x: xv };
    emitMarkerUpdate(index, xv, false);
  };
  const finish = (ev: PointerEvent) => {
    cleanup();
    const xv = pointerTarget(ev);
    markerDragState.value = null;
    emitMarkerUpdate(index, xv, true);
  };
  const cancel = () => {
    cleanup();
    markerDragState.value = null;
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("touchmove", blockScroll, { passive: false });
  markerDragCleanup = cleanup;
  markerDragState.value = { index, x: start };
}

/** Steps an arrow key moves with Shift held, and Page Up / Page Down move. */
const KEYBOARD_PAGE_STEPS = 10;

function onMarkerKeydown(index: number, e: KeyboardEvent) {
  const m = (props.markers ?? [])[index];
  if (!m || m.draggable === false) return;
  let xv: number;
  if (e.key === "Home" || e.key === "End") {
    // The end of the marker's range, on its snap grid.
    const domain = xDomain.value;
    xv = snapMarkerX(
      m,
      clampMarkerX(e.key === "Home" ? domain.min : domain.max, m),
    );
  } else {
    const paging = e.key === "PageUp" || e.key === "PageDown";
    const dir =
      e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "PageUp"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowDown" || paging
          ? -1
          : 0;
    if (dir === 0) return;
    const steps = e.shiftKey || paging ? KEYBOARD_PAGE_STEPS : 1;
    if (m.snap) {
      xv = clampMarkerX(toInternalX(m.x), m);
      for (let i = 0; i < steps; i++) xv = snapMarkerX(m, xv, dir);
    } else {
      const { min, max } = xDomain.value;
      const base =
        !xIsDate.value && !hasExplicitX.value ? 1 : (max - min) / 100 || 1;
      xv = clampMarkerX(toInternalX(m.x) + dir * base * steps, m);
    }
  }
  e.preventDefault();
  emitMarkerUpdate(index, xv, true);
}
</script>

<template>
  <ChartFullscreenHost v-bind="fullscreenHost">
    <div
      ref="containerRef"
      v-bind="$attrs"
      class="chart-wrapper line-chart-wrapper"
      :class="{
        'is-fullscreen': isFullscreen,
        'is-export-sized': isExportSized,
      }"
      :style="fullscreenStyle"
    >
      <div ref="widthProbeRef" />
      <!-- Rendered while expanded even with `menu` off, with nothing but
      the ✕ close button: the way back when `fullscreen` expanded it. -->
      <ChartMenu
        v-if="menu || isFullscreen"
        :items="menu ? menuItems : []"
        :is-fullscreen="isFullscreen"
        :status="menuAnnouncement"
        @close="exitFullscreen"
      >
        <template #toolbar>
          <ChartSizeControls :size="drawnSize" />
        </template>
      </ChartMenu>
      <div class="chart-sr-only" aria-live="polite">
        {{
          menuAnnouncement ||
          (isFullscreen ? "Chart expanded to fill window" : "")
        }}
      </div>
      <ChartLegendToggles
        v-if="legendToggle && legendToggleItems.length > 0"
        :items="legendToggleItems"
        :is-hidden="isHidden"
        :font-size="legendResolved.fontSize"
        :font-weight="legendResolved.fontWeight"
        @toggle="onLegendToggle"
        @hover="setHighlight"
      />
      <svg
        ref="svgRef"
        :width="width"
        :height="totalHeight"
        :role="svgRole || undefined"
        :aria-label="chartAriaLabel || undefined"
        :aria-describedby="chartDescribedBy"
      >
        <ChartPlotClip
          v-if="isZoomed"
          :id="clipId"
          :padding="padding"
          :inner-w="innerW"
          :inner-h="innerH"
          :open="clipOpen"
        />
        <!-- taller clip for section fills that extend to the label bar -->
        <ChartPlotClip
          v-if="isZoomed && hasExtendedSections"
          :id="sectionClipId"
          :padding="padding"
          :inner-w="innerW"
          :inner-h="innerH + sectionLayout.barOffset"
          :open="{ left: clipOpen.left, right: clipOpen.right }"
        />
        <ChartText
          :title="shownTitle"
          :title-style="chartTitleStyle"
          :subtitle-lines="subtitleLines"
          :subtitle-style="chartSubtitleStyle"
          :subtitle-id="subtitleId"
          :note-lines="noteLines"
          :note-style="chartNoteStyle"
          :note-id="noteId"
          :bounds="textBounds"
          :height="totalHeight"
          :left-x="headerLeftX"
        />
        <!-- inline legend -->
        <defs v-if="colorScaleResolved">
          <linearGradient :id="`${gradientId}-ramp`">
            <stop
              v-for="(st, j) in rampStops"
              :key="j"
              :offset="st.offset"
              :stop-color="st.color"
            />
          </linearGradient>
        </defs>
        <g v-if="positionedLegendItems.length > 0">
          <g
            v-for="(item, i) in positionedLegendItems"
            :key="'ileg' + i"
            :opacity="legendItemHidden(item) ? 0.4 : undefined"
            :class="{ 'legend-hoverable': legendHoverable(item) }"
            @mouseenter="onLegendEnter(item)"
            @mouseleave="onLegendLeave(item)"
            @click="onLegendClick(item)"
          >
            <rect
              v-if="legendHoverable(item)"
              class="legend-hit"
              :x="item.x - 4"
              :y="item.y - INLINE_LEGEND_ROW_HEIGHT / 2"
              :width="item.width + 8"
              :height="INLINE_LEGEND_ROW_HEIGHT"
              fill="transparent"
            />
            <!-- series indicator: line and/or dot -->
            <template v-if="item.type === 'series'">
              <rect
                v-if="item.line && item.ramp"
                :x="item.x"
                :y="item.y - 1"
                width="12"
                height="2"
                :fill="item.color"
              />
              <line
                v-else-if="item.line"
                :x1="item.x"
                :y1="item.y"
                :x2="item.x + 12"
                :y2="item.y"
                :stroke="item.color"
                stroke-width="2"
                :stroke-dasharray="item.dash"
              />
              <path
                v-if="item.dot && item.dot.shape && item.dot.shape !== 'circle'"
                data-testid="legend-dot"
                :d="
                  dotShapePath(item.dot.shape, item.x + 6, item.y, item.dot.r)
                "
                :fill="item.dot.fill"
                :fill-opacity="item.dot.opacity"
                :stroke="item.dot.stroke"
              />
              <circle
                v-else-if="item.dot"
                data-testid="legend-dot"
                :cx="item.x + 6"
                :cy="item.y"
                :r="item.dot.r"
                :fill="item.dot.fill"
                :fill-opacity="item.dot.opacity"
                :stroke="item.dot.stroke"
              />
            </template>
            <!-- color scale: title, min, ramp, max -->
            <ChartColorScaleLegend
              v-else-if="item.scale"
              :layout="item.scale"
              :x="item.x"
              :y="item.y"
              :fill="`url(#${gradientId}-ramp)`"
              :font-size="legendResolved.fontSize"
              :text-fill="legendResolved.fill"
              :font-weight="legendResolved.fontWeight"
            />
            <!-- area and section indicator: filled swatch -->
            <rect
              v-else
              :x="item.x"
              :y="item.y - 4"
              width="12"
              height="8"
              :fill="item.color"
              :fill-opacity="item.fillOpacity"
              :stroke="item.color"
              stroke-width="1.5"
            />
            <text
              v-if="!item.scale"
              :x="item.x + 18"
              :y="item.y + 4"
              :font-size="legendResolved.fontSize"
              :fill="legendResolved.fill"
              :font-weight="legendResolved.fontWeight"
              :text-decoration="
                legendItemHidden(item) ? 'line-through' : undefined
              "
            >
              {{ item.label }}
            </text>
          </g>
        </g>
        <!-- axes -->
        <line
          v-if="showsYAxis && !yLabelsAbove"
          :x1="snap(padding.left)"
          :y1="snap(padding.top)"
          :x2="snap(padding.left)"
          :y2="snap(padding.top + innerH)"
          stroke="currentColor"
          stroke-opacity="0.3"
        />
        <line
          :x1="snap(headerLeftX)"
          :y1="snap(padding.top + innerH)"
          :x2="snap(padding.left + innerW)"
          :y2="snap(padding.top + innerH)"
          stroke="currentColor"
          stroke-opacity="0.3"
        />
        <ChartGridLines
          v-if="yGridStyle"
          axis="y"
          :positions="yTickItems.map((t) => t.y)"
          :start="headerLeftX"
          :end="padding.left + innerW"
          :grid-style="yGridStyle"
        />
        <ChartGridLines
          v-if="xGridStyle"
          axis="x"
          :positions="xTickItems.map((t) => t.x)"
          :start="padding.top"
          :end="padding.top + innerH"
          :grid-style="xGridStyle"
        />
        <!-- y tick labels -->
        <text
          v-for="(tick, i) in showsYAxis ? yTickItems : []"
          :key="'y' + i"
          data-testid="y-tick"
          :x="yLabelsAbove ? headerLeftX : padding.left - 6"
          :y="yLabelsAbove ? tick.y - Y_LABEL_ABOVE_GAP : tick.y"
          :text-anchor="yLabelsAbove ? 'start' : 'end'"
          :dominant-baseline="yLabelsAbove ? undefined : 'middle'"
          :font-size="tickLabelResolved.fontSize"
          :fill="tickLabelResolved.fill"
          :font-weight="tickLabelResolved.fontWeight"
          :fill-opacity="tickLabelResolved.fillOpacity"
        >
          {{ tick.value }}
        </text>
        <ChartAxisLabels
          :x-label="xLabelInSectionRow ? undefined : xLabel"
          :x-label-align="xLabelAlign"
          :y-label="shownYLabel"
          :padding="padding"
          :inner-w="innerW"
          :inner-h="innerH"
          :height="totalHeight - footerHeight"
          :label-style="axisLabelResolved"
        />
        <!-- x-axis label, on the left of the first section label row -->
        <text
          v-if="xLabelInSectionRow"
          data-testid="x-axis-label"
          :x="padding.left"
          :y="sectionLabelBaseY + 10"
          text-anchor="start"
          :font-size="axisLabelResolved.fontSize"
          :fill="axisLabelResolved.fill"
          :font-weight="axisLabelResolved.fontWeight"
        >
          {{ xLabel }}
        </text>
        <!-- plot marks, clipped to the plot while zoomed -->
        <g :clip-path="isZoomed ? `url(#${clipId})` : undefined">
          <!-- areas -->
          <path
            v-for="{ a, areaIndex, path } in areaRender"
            :key="'area' + areaIndex"
            data-testid="area"
            :data-area="areaIndex"
            :d="path"
            class="legend-dim"
            :opacity="dimFor(a.legend)"
            :fill="a.color ?? 'currentColor'"
            :fill-opacity="a.opacity ?? 0.2"
            stroke="none"
            :style="blendStyle(a.blendMode)"
          />
          <!-- series whiskers (under their lines and dots) -->
          <ChartIntervals
            v-if="seriesIntervalList.length > 0"
            :intervals="seriesIntervalList"
            :defaults="intervalStyle"
            :project="projectInterval"
            :opacity-for="dimForInterval"
          />
          <!-- data lines and dots -->
          <g
            v-for="{ s, seriesIndex, path, points, gradient } in seriesRender"
            :key="seriesIndex"
            class="legend-dim"
            :opacity="dimFor(s.legend)"
          >
            <defs v-if="gradient">
              <linearGradient
                :id="gradient.id"
                gradientUnits="userSpaceOnUse"
                :x1="gradient.x1"
                :x2="gradient.x2"
                y1="0"
                y2="0"
              >
                <stop
                  v-for="(st, j) in gradient.stops"
                  :key="j"
                  :offset="st.offset"
                  :stop-color="st.color"
                />
              </linearGradient>
            </defs>
            <path
              v-if="s.line !== false && s.outline"
              :d="path"
              fill="none"
              :stroke="s.outlineColor ?? 'var(--color-bg-0, #fff)'"
              :stroke-width="(s.strokeWidth ?? 1.5) + (s.outlineWidth ?? 4)"
              stroke-linecap="round"
              stroke-linejoin="round"
              data-testid="line-outline"
              :data-series="seriesIndex"
            />
            <path
              v-if="s.line !== false"
              data-testid="line"
              :data-series="seriesIndex"
              :d="path"
              fill="none"
              :stroke="
                gradient ? `url(#${gradient.id})` : (s.color ?? 'currentColor')
              "
              :stroke-width="s.strokeWidth ?? 1.5"
              :stroke-opacity="s.lineOpacity ?? s.opacity ?? lineOpacity"
              :stroke-dasharray="lineDashArray(s, LINE_DASH)"
              :style="blendStyle(s.blendMode)"
            />
            <template v-if="s.dots">
              <template v-for="(pt, j) in points" :key="j">
                <path
                  v-if="pt.d"
                  :d="pt.d"
                  :fill="pt.fill"
                  :fill-opacity="pt.opacity"
                  :stroke="s.dotStroke ?? 'none'"
                  :style="blendStyle(s.blendMode)"
                />
                <circle
                  v-else
                  :cx="pt.x"
                  :cy="pt.y"
                  :r="pt.r"
                  :fill="pt.fill"
                  :fill-opacity="pt.opacity"
                  :stroke="s.dotStroke ?? 'none'"
                  :style="blendStyle(s.blendMode)"
                />
              </template>
            </template>
          </g>
          <!-- standalone intervals (above series, e.g. calibration targets) -->
          <ChartIntervals
            v-if="topIntervals.length > 0"
            :intervals="topIntervals"
            :defaults="intervalStyle"
            :project="projectInterval"
            :color-for="intervalColor"
            :opacity-for="dimForInterval"
          />
        </g>
        <!-- area sections (rendered above series) -->
        <g
          v-if="sectionRender.length > 0"
          :clip-path="
            isZoomed
              ? `url(#${hasExtendedSections ? sectionClipId : clipId})`
              : undefined
          "
        >
          <g
            v-for="r in sectionRender"
            :key="'areasec' + r.sectionIndex"
            class="legend-dim"
            :opacity="
              r.sec.seriesIndex != null
                ? dimForSeries(r.sec.seriesIndex)
                : undefined
            "
          >
            <path
              data-testid="section-fill"
              :data-section="r.sectionIndex"
              :data-series="r.sec.seriesIndex"
              :d="r.fillPath"
              :fill="r.color"
              :fill-opacity="r.sec.opacity ?? 0.15"
              stroke="none"
            />
            <path
              v-if="r.sec.seriesIndex != null"
              data-testid="section-line"
              :data-section="r.sectionIndex"
              :data-series="r.sec.seriesIndex"
              :d="r.linePath"
              fill="none"
              :stroke="r.sec.lineColor ?? r.color"
              :stroke-width="r.sec.strokeWidth ?? 2"
              :stroke-dasharray="r.sec.dashed ? '6 3' : undefined"
            />
            <!-- vertical edge lines for full-height sections -->
            <template v-if="r.sec.seriesIndex == null">
              <line
                v-for="(x, j) in [r.startX, r.endX]"
                :key="j"
                data-testid="section-edge"
                :data-section="r.sectionIndex"
                :x1="x"
                :y1="padding.top"
                :x2="x"
                :y2="r.bottomY"
                :stroke="r.sec.lineColor ?? r.color"
                :stroke-width="r.sec.strokeWidth ?? 2"
                :stroke-dasharray="r.sec.dashed ? '6 3' : undefined"
              />
            </template>
          </g>
        </g>
        <!-- x tick labels (after the sections so they read over an extended fill) -->
        <text
          v-for="(tick, i) in xTickItems"
          :key="'x' + i"
          data-testid="x-tick"
          :x="tick.x"
          :y="padding.top + innerH + 16"
          :text-anchor="tick.anchor"
          :font-size="tickLabelResolved.fontSize"
          :fill="tickLabelResolved.fill"
          :font-weight="tickLabelResolved.fontWeight"
          :fill-opacity="tickLabelResolved.fillOpacity"
        >
          {{ tick.value }}
        </text>
        <!-- Tooltip: crosshair line -->
        <line
          v-if="hasTooltipSlot && hoverIndex !== null && inPlotX(hoverX)"
          :x1="snap(hoverX)"
          :y1="padding.top"
          :x2="snap(hoverX)"
          :y2="padding.top + innerH"
          stroke="currentColor"
          stroke-opacity="0.3"
          stroke-dasharray="4 2"
          pointer-events="none"
        />
        <!-- Tooltip: hover dots -->
        <g
          v-for="(dot, i) in hoverDots"
          :key="'hd' + i"
          class="legend-dim"
          data-testid="hover-dot"
          :opacity="dimForSeries(dot.seriesIndex)"
          :fill="dot.fill"
          stroke="var(--color-bg-0, #fff)"
          stroke-width="2"
          pointer-events="none"
        >
          <path v-if="dot.d" :d="dot.d" />
          <circle v-else :cx="dot.x" :cy="dot.y" :r="dot.r" />
        </g>
        <!-- drag-to-zoom selection -->
        <ChartBrushRect v-if="brushRect" :rect="brushRect" />
        <!-- Tooltip / zoom: interaction overlay -->
        <rect
          v-if="hasTooltipSlot || zoom"
          data-testid="chart-overlay"
          class="line-chart-hover-surface line-chart-plot-overlay"
          :x="padding.left"
          :y="padding.top"
          :width="innerW"
          :height="innerH"
          fill="transparent"
          style="cursor: crosshair; touch-action: pan-y"
          v-bind="
            hasTooltipSlot && hoverGrid.length > 0
              ? {
                  tabindex: 0,
                  role: 'slider',
                  'aria-orientation': 'horizontal',
                  'aria-label': tooltipKeyboardLabel,
                  'aria-valuemin': keyboardRange.first,
                  'aria-valuemax': keyboardRange.last,
                  'aria-valuenow': keyboardNow,
                  'aria-valuetext': keyboardValueText,
                }
              : {}
          "
          v-on="plotHandlers"
          @focus="onPlotFocus"
          @blur="onPlotBlur"
          @keydown="onPlotKeydown"
        />
        <!-- annotations (top layer) -->
        <ChartAnnotations
          v-if="annotations && annotations.length > 0"
          :annotations="annotations"
          :project="projectAnnotation"
          :bounds="bounds"
        />
        <!-- markers: draggable vertical rules, painted above all series -->
        <g
          v-for="m in renderedMarkers"
          :key="'marker' + m.index"
          class="line-chart-marker"
          :class="{ 'is-draggable': m.draggable }"
        >
          <line
            v-if="m.outline"
            data-testid="marker-outline"
            :x1="m.px"
            :y1="m.lineTop"
            :x2="m.px"
            :y2="padding.top + innerH"
            :stroke="m.outlineColor"
            :stroke-width="m.strokeWidth + m.outlineWidth"
          />
          <line
            data-testid="marker-line"
            :x1="m.px"
            :y1="m.lineTop"
            :x2="m.px"
            :y2="padding.top + innerH"
            :stroke="m.color"
            :stroke-width="m.strokeWidth"
            :stroke-dasharray="m.dash"
          />
          <path
            v-if="m.labelBgPath"
            data-testid="marker-label-bg"
            class="line-chart-marker-pill"
            :d="m.labelBgPath"
            :fill="m.labelBg"
            @pointerdown="onMarkerPointerDown(m.index, $event)"
          />
          <text
            v-if="m.label"
            data-testid="marker-label"
            class="line-chart-marker-label"
            :x="m.labelX"
            :y="m.labelY"
            :text-anchor="m.anchor"
            :font-size="m.labelFontSize"
            :font-weight="m.labelFontWeight"
            :fill="m.labelFill"
            :stroke="m.labelOutlineColor"
            :stroke-width="m.labelOutlineWidth"
            stroke-linejoin="round"
            paint-order="stroke fill"
            @pointerdown="onMarkerPointerDown(m.index, $event)"
          >
            {{ m.label }}
          </text>
          <text
            v-if="m.readout"
            data-testid="marker-value"
            :x="m.readout.x"
            :y="padding.top + innerH - MARKER_VALUE_GAP"
            :text-anchor="m.readout.anchor"
            :font-size="m.readout.fontSize"
            :font-weight="m.readout.fontWeight"
            :fill="m.readout.fill"
            :stroke="m.readout.outlineColor"
            :stroke-width="m.readout.outlineWidth"
            stroke-linejoin="round"
            paint-order="stroke fill"
            pointer-events="none"
            :style="blendStyle(m.readout.blendMode)"
          >
            {{ m.readout.text }}
          </text>
          <rect
            v-if="m.clearance"
            data-testid="marker-clearance"
            class="line-chart-hover-surface"
            :x="m.clearance.x"
            :y="m.clearance.y"
            :width="m.clearance.width"
            :height="MARKER_LABEL_CLEARANCE"
            fill="transparent"
            style="cursor: ew-resize; touch-action: none"
            v-on="hoverHandlers"
            @pointerdown="onMarkerPointerDown(m.index, $event)"
          />
          <line
            v-if="m.draggable"
            data-testid="marker-hit"
            class="line-chart-marker-hit line-chart-hover-surface"
            :x1="m.px"
            :y1="m.hitTop"
            :x2="m.px"
            :y2="padding.top + innerH"
            stroke="transparent"
            stroke-width="14"
            role="slider"
            tabindex="0"
            aria-orientation="horizontal"
            :aria-label="m.ariaLabel"
            :aria-valuemin="m.ariaMin"
            :aria-valuemax="m.ariaMax"
            :aria-valuenow="m.ariaNow"
            :aria-valuetext="m.ariaText"
            style="cursor: ew-resize; touch-action: none"
            v-on="hoverHandlers"
            @pointerdown="onMarkerPointerDown(m.index, $event)"
            @keydown="onMarkerKeydown(m.index, $event)"
          />
        </g>
        <!-- area section labels: a bar along the bottom of the extended fill, text beneath -->
        <g
          v-for="(item, i) in sectionLabels.labels"
          :key="'seclab' + i"
          data-testid="section-label"
        >
          <line
            data-testid="section-bar"
            :x1="item.barX1"
            :y1="sectionBarY"
            :x2="item.barX2"
            :y2="sectionBarY"
            :stroke="item.barColor"
            :stroke-opacity="item.barOpacity"
            :stroke-width="item.barWidth"
          />
          <text
            v-if="item.labelText"
            :x="item.x"
            :y="sectionLabelBaseY + item.row * sectionLayout.rowHeight + 10"
            :font-size="item.labelStyle.fontSize"
            :font-weight="item.labelStyle.fontWeight"
            :fill="item.labelStyle.fill"
          >
            {{ item.labelText }}
          </text>
          <text
            v-if="item.descText"
            :x="item.x"
            :y="sectionLabelBaseY + item.row * sectionLayout.rowHeight + 24"
            :font-size="item.descStyle.fontSize"
            :font-weight="item.descStyle.fontWeight"
            :fill="item.descStyle.fill"
            :fill-opacity="item.descStyle.fillOpacity"
          >
            {{ item.descText }}
          </text>
        </g>
      </svg>
      <ChartZoomControls
        v-if="isZoomed"
        reset-only
        :position="
          menu && (hasMenuItems || isFullscreen) ? 'beside-menu' : 'right'
        "
        :is-fullscreen="isFullscreen"
        @reset="resetZoom"
      />
      <!-- Tooltip floating content -->
      <div
        v-if="hasTooltipSlot && hoverIndex !== null && hoverSlotProps"
        ref="tooltipRef"
        class="chart-tooltip-content"
        :style="{
          position: 'absolute',
          top: '0',
          left: '0',
          willChange: 'transform',
          transform: tooltipPos
            ? `translate3d(${tooltipPos.left}px, ${tooltipPos.top}px, 0) translateY(-50%)`
            : 'translateY(-50%)',
          visibility: tooltipPos ? 'visible' : 'hidden',
        }"
      >
        <slot name="tooltip" v-bind="hoverSlotProps">
          <ChartTooltipContent
            :title="hoverSlotProps.title"
            :values="hoverSlotProps.values"
            :areas="hoverSlotProps.areas"
            :intervals="hoverSlotProps.intervals"
            :format="hoverSlotProps.format"
            :color-label="colorScaleResolved?.label"
            :color-format="colorScaleResolved?.format"
          />
        </slot>
      </div>
      <a
        v-if="downloadLinkText"
        class="chart-download-link line-chart-download-link"
        :href="csvHref!"
        :download="`${menuFilename()}.csv`"
      >
        {{ downloadLinkText }}
      </a>
      <button
        v-if="downloadButtonText"
        type="button"
        class="chart-download-button line-chart-download-button"
        @click="triggerCsvDownload"
      >
        {{ downloadButtonText }}
      </button>
    </div>
  </ChartFullscreenHost>
</template>

<style scoped>
.line-chart-marker-pill {
  transition: filter 120ms;
}
.line-chart-marker.is-draggable
  :is(.line-chart-marker-pill, .line-chart-marker-label) {
  cursor: ew-resize;
}
.line-chart-marker.is-draggable:hover .line-chart-marker-pill,
.line-chart-marker:has(.line-chart-marker-hit:focus-visible)
  .line-chart-marker-pill {
  filter: brightness(0.85);
}
.line-chart-marker-hit,
.line-chart-plot-overlay {
  outline: none;
}

.line-chart-plot-overlay:focus-visible {
  outline: 2px solid var(--color-primary, #0057b7);
  outline-offset: -2px;
}

.line-chart-marker-hit:focus-visible {
  outline: 2px solid var(--color-primary, #0057b7);
  outline-offset: 2px;
}
</style>
