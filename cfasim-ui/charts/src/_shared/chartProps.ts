/**
 * Prop / slot / emit types shared by LineChart and BarChart. Component
 * authors compose these with chart-specific props via TypeScript
 * intersection (e.g. `defineProps<ChartCommonProps & MyExtraProps>()`).
 */

import type { BoxStats, NumberFormat } from "@cfasim-ui/shared";
import type { ChartAnnotation } from "./annotations.js";
import type { ChartControlsPosition } from "./chartControls.js";
import type { LineCurve } from "./curve.js";
import type { DashPattern, DotShape } from "./lineMark.js";
import type { GridStyle } from "./grid.js";
import type { ChartInterval, IntervalStyle } from "./intervals.js";
import type { ChartPadding } from "./useChartPadding.js";
import type { ChartPartVisibility } from "./useChartPartVisibility.js";

/**
 * Visual styling for the chart title, subtitle or note. All fields
 * optional; unspecified fields fall back to the chart's defaults, which
 * for the title are font-size 14, line-height 18, font-weight 600,
 * currentColor, align "left" (`subtitleStyle` and `noteStyle` list
 * theirs). `lineHeight` is in pixels and controls spacing between lines.
 */
export interface TitleStyle {
  fontSize?: number;
  lineHeight?: number;
  color?: string;
  fontWeight?: number | string;
  /** Horizontal alignment of the text. Default: `"left"`. */
  align?: "left" | "center" | "right";
}

/**
 * Visual styling for axis labels, tick labels, and legend text. Each
 * field is optional; unspecified fields fall back to that element's
 * default. When `color` is set, the default fill-opacity (used by tick
 * labels) is dropped so the exact color is rendered.
 */
export interface LabelStyle {
  fontSize?: number;
  color?: string;
  fontWeight?: number | string;
}

/**
 * CSS `mix-blend-mode` values usable on chart series. Drives how a
 * series' pixels combine with what's painted behind them. Useful for
 * overlapping series (e.g. `"multiply"` darkens light fills where bars
 * overlap; `"screen"` lightens dark fills).
 */
export type BlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "darken"
  | "lighten"
  | "color-dodge"
  | "color-burn"
  | "hard-light"
  | "soft-light"
  | "difference"
  | "exclusion"
  | "hue"
  | "saturation"
  | "color"
  | "luminosity";

/**
 * Visual styling shared by anything drawn as "a stroked line with
 * optional dots" — used by `LineChart`'s `Series` and `BarChart`'s
 * `BarSummaryLine`. Chart-specific data (y/x arrays, scaling overrides,
 * tooltip/outline behavior) lives on the extending type.
 */
export interface LineMarkStyle {
  color?: string;
  strokeWidth?: number;
  /** Dashed line, in the chart's default pattern. See `dash` for others. */
  dashed?: boolean;
  /**
   * SVG `stroke-dasharray` for the line: the raw string (`"2 6"`), one
   * number, or a list of numbers. Wins over `dashed`. Giving each line
   * its own pattern tells them apart without relying on color.
   */
  dash?: DashPattern;
  opacity?: number;
  /**
   * CSS `mix-blend-mode` applied to the line and dots. Lets overlapping
   * marks combine their colors instead of one obscuring the other.
   */
  blendMode?: BlendMode;
  /**
   * How the line connects its points: `"linear"` (default), `"step"`,
   * `"step-before"`, `"step-after"` or `"monotone"`. See `LineCurve`.
   */
  curve?: LineCurve;
  /** Draw a dot at each sample point. Default false. */
  dots?: boolean;
  /** Radius of each dot in pixels, or one per point (see `PerPoint`). */
  dotRadius?: PerPoint<number>;
  /**
   * Shape of each dot: `"circle"` (default), `"square"`, `"diamond"`,
   * `"triangle"`, `"triangle-down"`, `"triangle-left"`,
   * `"triangle-right"`, `"cross"`, `"x"` or `"star"`, each covering about
   * the area of a circle of `dotRadius`. The legend draws the same shape.
   */
  dotShape?: DotShape;
  /** Label shown in the inline legend. */
  legend?: string;
  /**
   * Whether this mark appears in the inline legend. Defaults to true.
   * Has no effect when `legend` is unset.
   */
  showInLegend?: boolean;
}

/** Legend item flow: packed rows, auto-fit equal columns, or a fixed count. */
export type LegendLayout = "inline" | "grid" | { columns: number };

/**
 * Props common to every cartesian chart component (`LineChart`, `BarChart`,
 * `Heatmap`). Series/value-axis props live on `ChartCommonProps`.
 */
export interface ChartBaseProps {
  width?: number;
  height?: number;
  /**
   * Chart title. `\n` in the string creates additional lines, each
   * adding `titleStyle.lineHeight` (default 18px) of vertical space.
   */
  title?: string;
  /** Styling for the chart title. See `TitleStyle`. */
  titleStyle?: TitleStyle;
  /**
   * Secondary text under the title, smaller and lighter. Wraps to the
   * plot width, and `\n` forces a line break. Drawn with or without a
   * `title`.
   */
  subtitle?: string;
  /**
   * Styling for the subtitle. Defaults: font-size 12, line-height 16,
   * font-weight 400, and the title's `align`. See `TitleStyle`.
   */
  subtitleStyle?: TitleStyle;
  /**
   * Text at the bottom of the chart, under the x-axis label and a bottom
   * legend: a source, a caveat, a method. Wraps to the plot width, and
   * `\n` forces a line break. Its lines come out of the chart's `height`,
   * so the plot shrinks to make room.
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
   * title's line, or a row under the title and subtitle when that line has
   * no room. `"left"` is always that row, in line with the title.
   */
  controlsPosition?: ChartControlsPosition;
  /**
   * ARIA role for the chart's `<svg>`. Defaults to `"img"` when an accessible
   * name is present (from `ariaLabel` or `title`), so screen readers announce
   * the chart as a single labeled image instead of exposing the individual
   * marks. The menu and download controls sit outside the `<svg>`, so they
   * stay reachable regardless. Pass your own role to override.
   */
  role?: string;
  /**
   * Accessible name for the chart, announced by screen readers via the
   * `<svg>`'s `aria-label`. Defaults to the `title` prop. The individual
   * marks aren't exposed to assistive tech, so set this to a short summary of
   * what the chart shows. The `subtitle` and `note` are announced after it,
   * as the chart's description.
   */
  ariaLabel?: string;
  /** Styling for axis labels (the `xLabel` / `yLabel` text). */
  axisLabelStyle?: LabelStyle;
  /** Styling for axis tick labels (the numbers/categories on each axis). */
  tickLabelStyle?: LabelStyle;
  /** Styling for the inline legend item labels. */
  legendStyle?: LabelStyle;
  /**
   * Where the inline legend sits: `"top"` (default) between the title and
   * the plot, or `"bottom"` under the x-axis label. Either way the legend
   * wraps to as many rows as it needs within the chart's `height`, and
   * the plot shrinks to stay clear of it.
   */
  legendPosition?: "top" | "bottom";
  xLabel?: string;
  yLabel?: string;
  /**
   * Horizontal placement of `xLabel`: centered under the plot or at its
   * left edge. When omitted it is centered, except on `LineChart` while
   * area-section labels are showing, where it joins their first row at
   * the left.
   */
  xLabelAlign?: "left" | "center";
  debounce?: number;
  /**
   * Show the chart menu. On by default, except in a `ChartFacets`
   * whose menu covers every panel.
   */
  menu?: boolean | string;
  /**
   * Which chart menu items to offer, in the menu's fixed order. Default:
   * all of them. The copy items also need the clipboard (a secure context).
   */
  menuItems?: ChartMenuItemKey[];
  /**
   * Custom per-index data forwarded to the `tooltip` slot. Accepts a
   * plain array or any `ArrayLike` (e.g. a typed-array column).
   */
  tooltipData?: ArrayLike<unknown>;
  /**
   * Tooltip activation mode. `"none"` keeps the tooltip off where
   * `provideChartDefaults` sets a trigger.
   */
  tooltipTrigger?: "hover" | "click" | "none";
  /** Boundary for tooltip flip/clamp. Default: `"window"`. */
  tooltipClamp?: "none" | "chart" | "window";
  /**
   * Formatter for numeric values shown in the default tooltip. Accepts a
   * preset name, a printf-style format string, or a function. When
   * omitted, the chart falls back to its value-axis tick formatter, then
   * `formatTick`. See `formatNumber` in `@cfasim-ui/shared`.
   */
  tooltipValueFormat?: NumberFormat;
  /**
   * Heading of the default tooltip, from the hovered x (or category)
   * label as the axis formats it and the hovered index, e.g.
   * `(label) => \`Day ${label}\``.
   */
  tooltipTitle?: (label: string, index: number) => string;
  /**
   * Custom CSV content (string or function) for the Download CSV menu
   * item. When omitted, CSV is generated from the chart's series.
   */
  csv?: string | (() => string);
  /** Filename (without extension) for SVG, PNG, and CSV downloads. */
  filename?: string;
  /**
   * Show a plain text link below the chart to download CSV. Pass `true`
   * for the default label or a string to customize.
   */
  downloadLink?: boolean | string;
  /**
   * Show a `<button>` below the chart to download CSV. Pass `true` for
   * the default label or a string to customize. When set, the CSV menu
   * item is suppressed. Mutually exclusive with `downloadLink`; if both
   * are set, `downloadButton` wins.
   */
  downloadButton?: boolean | string;
  /**
   * Whether the chart is expanded to fill the window. Use
   * `v-model:fullscreen` to follow the menu's Fullscreen item and the close
   * button, or to expand the chart yourself.
   */
  fullscreen?: boolean;
  /**
   * Where to teleport the expanded chart's dialog. A CSS selector or
   * element; the dialog stays beside the chart when unset. Rarely needed:
   * the expanded chart is a modal dialog in the browser's top layer, so no
   * ancestor's `transform`, `overflow` or stacking context can trap or
   * cover it.
   */
  fullscreenTarget?: string | HTMLElement;
  /**
   * Extra padding (pixels) added around the plot. Number = same on all
   * sides; object = per-side. Useful for giving annotations or other
   * overlays room to extend past the data area without clipping.
   */
  chartPadding?: ChartPadding;
}

/**
 * Props common to series/axis charts (`LineChart` and `BarChart`).
 */
export interface ChartCommonProps extends ChartBaseProps {
  /**
   * How the legend items flow. `"inline"` (default) packs them left to
   * right, wrapping when a row is full. `"grid"` lines them up in equal
   * columns as wide as the longest item, as many as fit the plot width;
   * `{ columns }` fixes the column count instead.
   */
  legendLayout?: LegendLayout;
  /**
   * Fade every other mark while a legend item is hovered (or its toggle
   * button focused), so only that series shows. Default `false`. The
   * `legend-hover` and `legend-click` events report the label under the
   * pointer either way once the legend is interactive (this or
   * `legendToggle`).
   */
  legendHighlight?: boolean;
  /**
   * Let readers show and hide marks by clicking their inline legend
   * item. Default `false`. Each toggleable item gets a real `<button>`
   * (keyboard focusable, state exposed via `aria-pressed`). Hidden marks
   * leave the plot and the tooltip, and the value axis rescales to what
   * remains; CSV downloads keep every series. `"isolate"` makes a click
   * hide every other mark instead, and a second click on the only mark
   * left brings them all back.
   */
  legendToggle?: boolean | "isolate";
  /**
   * Legend labels of the marks currently hidden. Marks sharing a
   * `legend` label hide together. Bind with `v-model:hidden-series` to
   * control or observe the state; when omitted the chart tracks it
   * internally. Applies whether or not `legendToggle` is set.
   */
  hiddenSeries?: string[];
  /**
   * Enable drag-to-zoom. Default `false`. With `true`, a roughly straight
   * drag along the main axis (x, or the category axis of a BarChart) zooms
   * that axis only and the value axis rescales to the visible data; a
   * drag that also covers some distance on the other axis draws a box and
   * zooms both axes to it. `"x"` restricts zooming to the main axis. A
   * reset button appears while zoomed, and double-clicking the plot also
   * resets. Mouse only: touch and pen drags keep scrubbing the tooltip
   * and scrolling the page.
   */
  zoom?: boolean | "x";
  /**
   * Where the y tick labels sit: `"beside"` the axis (default), or
   * `"above"` their grid lines, which then start at the chart's left edge
   * in place of the axis line. `"above"` takes only the width of the labels
   * from the plot, for small charts. It needs the grid lines on (`yGrid` on
   * `LineChart`), and does nothing on a horizontal `BarChart`, whose y axis
   * has the categories.
   */
  yTickLabelPosition?: "beside" | "above";
  /** Annotations rendered as the top layer of the chart. */
  annotations?: readonly ChartAnnotation[];
  /**
   * Whiskers drawn at arbitrary positions on the main axis: a line from
   * `lower` to `upper` on the value axis with end caps, and optionally a
   * dot at `value`. Independent of any series, so they suit calibration
   * targets and observed ranges on a trajectory plot. For one whisker
   * per data point, set `lower` / `upper` on the series instead. See
   * `ChartInterval`.
   */
  intervals?: readonly ChartInterval[];
  /**
   * Default styling for every interval on the chart, both `intervals`
   * and series `lower` / `upper` whiskers. A field set on an individual
   * interval wins. See `IntervalStyle`.
   */
  intervalStyle?: IntervalStyle;
  /**
   * Default styling for every grid on the chart (`xGrid` / `yGrid` on
   * `LineChart`, `valueGrid` on `BarChart`). Does not turn a grid on by
   * itself; a `GridStyle` passed to the axis prop wins field by field.
   * See `GridStyle`.
   */
  gridStyle?: GridStyle;
}

/** Whether a `PerPoint` style is a function, which needs a `PointContext`. */
export function isPointFn(v: unknown): boolean {
  return typeof v === "function";
}

/** The point a `PerPoint` style function is styling. */
export interface PointContext {
  /** The point's value. */
  value: number;
  /** Its index in the series' data. */
  index: number;
  /**
   * Its x position in data units: epoch ms on a date axis, and the
   * category index on a BarChart without a continuous `x`.
   */
  x: number;
  /** Index of its series (or BarChart summary line). */
  seriesIndex: number;
  /** That series' resolved color. */
  color: string;
}

/**
 * A dot style that is one value for every point, an array (or typed
 * array) parallel to the data with one value per point, or a function of
 * the point, e.g. sizes or colors encoding a third variable on a scatter
 * plot. `undefined` or `NaN` (from any of them) falls back to the default,
 * so a typed array can mark missing entries with `NaN`.
 */
export type PerPoint<T> =
  T | ArrayLike<T> | ((point: PointContext) => T | undefined);

/**
 * A `PerPoint` style's single value when it is one for every point, else
 * `undefined` (arrays, functions and NaN). Used where one swatch stands for
 * the whole series, such as the legend.
 */
export function uniformPoint<T>(v: PerPoint<T> | undefined): T | undefined {
  if (typeof v === "function" || (typeof v === "object" && v !== null))
    return undefined;
  return v === v ? (v as T | undefined) : undefined;
}

/** Largest dot drawn in a legend swatch, so big data dots stay in the row. */
export const LEGEND_DOT_MAX_RADIUS = 4;

/**
 * A `PerPoint` style's value for point `index`. `point` is only read by a
 * function style, so callers build it only when one is set.
 */
export function atPoint<T>(
  v: PerPoint<T> | undefined,
  index: number,
  point?: PointContext,
): T | undefined {
  const r =
    typeof v === "function"
      ? (v as (p: PointContext) => T | undefined)(point!)
      : typeof v === "object" && v !== null
        ? (v as ArrayLike<T>)[index]
        : v;
  // NaN is the only value not equal to itself.
  return r === r ? r : undefined;
}

/**
 * Inline style for a `mix-blend-mode`, or nothing for `undefined` /
 * `"normal"` (the CSS default), so an untouched element gets no style.
 */
export function blendStyle(
  mode: BlendMode | undefined,
): { mixBlendMode: BlendMode } | undefined {
  return mode && mode !== "normal" ? { mixBlendMode: mode } : undefined;
}

/** Payload emitted on `hover` from a cartesian chart. */
export type ChartHoverPayload = { index: number } | null;

/** One per-series value passed to the tooltip slot. */
export interface ChartTooltipValue {
  value: number;
  color: string;
  seriesIndex: number;
  /** The series' `tooltipLabel`, else its `legend`. */
  label?: string;
  /** Low end of the series' interval at this point, when it has `lower` / `upper`. */
  lower?: number;
  /** High end of the series' interval at this point. */
  upper?: number;
  /** The series' `colorValue` at this point (LineChart `colorScale`). */
  colorValue?: number;
  /**
   * The series' box-and-whisker summary at this point (BarChart `box`
   * series); `value` is then its median.
   */
  box?: BoxStats;
}

/** One top-level interval sitting at the hovered position. */
export interface ChartTooltipInterval {
  lower: number;
  upper: number;
  value?: number;
  color: string;
  label?: string;
}

/** Properties common to every chart's tooltip slot. */
export interface ChartTooltipBaseProps {
  /**
   * Hovered position. BarChart: the category index. LineChart: the
   * index into the sorted union of x values of tooltip-visible series,
   * which is the point index when every series shares one x set. On a
   * LineChart with no series, the union of the named areas' x values.
   */
  index: number;
  values: ChartTooltipValue[];
  /** Top-level `intervals` whose `x` lands on the hovered position. */
  intervals: ChartTooltipInterval[];
  data: unknown;
  /** Heading of the default tooltip: the x / category label after `tooltipTitle`. */
  title?: string;
  /** The chart's tooltip value formatter (`tooltipValueFormat`, then the axis format). */
  format: (value: number) => string;
}

/** The chart menu's items, in the order the menu lists them. */
export type ChartMenuItemKey =
  "fullscreen" | "save-png" | "copy-png" | "save-svg" | "copy-svg" | "csv";

export const CHART_MENU_ITEM_KEYS: readonly ChartMenuItemKey[] = [
  "fullscreen",
  "save-png",
  "copy-png",
  "save-svg",
  "copy-svg",
  "csv",
];
