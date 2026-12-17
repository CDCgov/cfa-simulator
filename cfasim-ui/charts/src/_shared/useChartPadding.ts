import { computed } from "vue";
import type { LabelStyle, LegendLayout, TitleStyle } from "./chartProps.js";
import type { HeaderControls } from "./chartControls.js";
import { wrapText } from "./textWrap.js";
import { textWidthOrEstimate } from "./xAxis.js";

/** Vertical space reserved per row of the inline legend strip. */
export const INLINE_LEGEND_ROW_HEIGHT = 20;
/** Default line height (px) for the chart title; overridable per chart. */
export const TITLE_LINE_HEIGHT = 18;
/** Default font size (px) for the chart title; overridable per chart. */
export const TITLE_FONT_SIZE = 14;
/** Default font weight for the chart title; overridable per chart. */
export const TITLE_FONT_WEIGHT: number | string = 600;
/** Default font size (px) for axis labels (`xLabel` / `yLabel`). */
export const AXIS_LABEL_FONT_SIZE = 13;
/** Default font size (px) for axis tick labels (the numbers on each axis). */
export const TICK_LABEL_FONT_SIZE = 10;
/** Default fill-opacity for tick labels when no custom color is set. */
export const TICK_LABEL_OPACITY = 0.6;
/** Default font size (px) for inline legend item labels. */
export const LEGEND_FONT_SIZE = 11;
/** Vertical space below the title's last baseline before the next element. */
const TITLE_BOTTOM_GAP = 8;
/** Defaults for the subtitle; overridable per chart with `subtitleStyle`. */
export const SUBTITLE_DEFAULTS = {
  fontSize: 12,
  lineHeight: 16,
  fontWeight: 400,
};
/** Defaults for the note; overridable per chart with `noteStyle`. */
export const NOTE_DEFAULTS = { fontSize: 11, lineHeight: 14, fontWeight: 400 };
/** Fill-opacity of the subtitle and the note when no custom color is set. */
export const SECONDARY_TEXT_OPACITY = 0.75;
/** Space between the title's last line and the subtitle's first. */
const SUBTITLE_TOP_GAP = 2;
/** Space between the note and whatever sits above it. */
const NOTE_TOP_GAP = 8;
/** Distance from the note's last baseline to the svg's bottom edge. */
export const NOTE_BOTTOM_INSET = 4;
/** Left padding for a value axis' tick labels, and with a `yLabel` beside them. */
export const CARTESIAN_LEFT_PADDING = { plain: 50, withYLabel: 56 };
/** Right padding of every cartesian chart, before `chartPadding`. */
export const CARTESIAN_RIGHT_PADDING = 10;
/** Bottom padding for an axis' tick labels, and with an `xLabel` under them. */
export const CARTESIAN_BOTTOM_PADDING = { plain: 30, withXLabel: 38 };

/**
 * Resolve a `LabelStyle` against per-element defaults. Returns the
 * fields the chart's `<text>` element needs. When `style.color` is set,
 * the default fill-opacity is dropped so the exact color renders.
 */
export function resolveLabelStyle(
  style: LabelStyle | undefined,
  defaults: { fontSize: number; fillOpacity?: number },
): {
  fontSize: number;
  fill: string;
  fontWeight: number | string | undefined;
  fillOpacity: number | undefined;
} {
  return {
    fontSize: style?.fontSize ?? defaults.fontSize,
    fill: style?.color ?? "currentColor",
    fontWeight: style?.fontWeight,
    fillOpacity: style?.color != null ? undefined : defaults.fillOpacity,
  };
}

/**
 * Where the title and the subtitle under it sit, from the top of the svg:
 * each title line takes `titleLineHeight`, then the subtitle's lines start
 * at `subtitleTop`. `height` is 0 with neither.
 */
export function headerLayout(header: {
  title: string | undefined;
  titleStyle: TitleStyle | undefined;
  subtitleLines: readonly string[];
  subtitleStyle: TitleStyle | undefined;
}) {
  const titleLines = header.title ? header.title.split("\n") : [];
  const titleLineHeight = header.titleStyle?.lineHeight ?? TITLE_LINE_HEIGHT;
  const subtitleLineHeight =
    header.subtitleStyle?.lineHeight ?? SUBTITLE_DEFAULTS.lineHeight;
  const titleBottom = titleLines.length * titleLineHeight;
  const subtitleTop =
    titleBottom + (titleLines.length > 0 ? SUBTITLE_TOP_GAP : 0);
  const height =
    header.subtitleLines.length > 0
      ? subtitleTop + header.subtitleLines.length * subtitleLineHeight
      : titleBottom;
  return {
    titleLines,
    titleLineHeight,
    subtitleTop,
    subtitleLineHeight,
    height,
  };
}

/** Space between the title and controls on its line. */
const CONTROLS_TITLE_GAP = 16;
/** Space between the header's last baseline and controls under it. */
const CONTROLS_ROW_GAP = 8;
/** Controls that start above this are beside the menu's trigger. */
const MENU_CORNER_HEIGHT = 40;
/** Half the height of capitals, as a share of the font size. */
const HALF_CAP_HEIGHT = 0.35;

/** Where controls sit, in svg pixels. */
export interface PlacedControls {
  top: number;
  /** Kept clear for the menu at the right. */
  insetRight: number;
  /** Center of the controls, when they share a line with the menu. */
  menuCenter: number | undefined;
}

/**
 * The title and subtitle with the chart's controls: on the title's line when
 * they are at the right and fit there, else in a row under the text.
 */
export function headerWithControls(header: {
  title: string | undefined;
  titleStyle: TitleStyle | undefined;
  subtitleStyle: TitleStyle | undefined;
  /** The subtitle's lines, wrapped to leave `reserved` pixels free. */
  wrapSubtitle: (reserved: number) => readonly string[];
  controls: HeaderControls | null;
  /** Width the header has, up to the plot's right edge. */
  width: number;
  /** Space between that edge and the svg's. */
  paddingRight: number;
  fontFamily: string;
}) {
  const { title, titleStyle, subtitleStyle, controls } = header;
  const isRight = controls?.position === "right";
  const besideMenu = isRight
    ? Math.max(0, controls.menuWidth - header.paddingRight)
    : 0;
  const fontSize = titleStyle?.fontSize ?? TITLE_FONT_SIZE;

  function fitsBesideTitle(): boolean {
    if (!title || !isRight || (titleStyle?.align ?? "left") !== "left") {
      return false;
    }
    const fontWeight = titleStyle?.fontWeight ?? TITLE_FONT_WEIGHT;
    const font = `${fontWeight} ${fontSize}px ${header.fontFamily}`;
    const titleWidth = Math.max(
      ...title
        .split("\n")
        .map((line) => textWidthOrEstimate(line, font, fontSize)),
    );
    const taken = titleWidth + CONTROLS_TITLE_GAP + controls.width + besideMenu;
    return taken <= header.width;
  }

  const isBeside = fitsBesideTitle();
  const subtitleLines = header.wrapSubtitle(
    isBeside ? controls!.width + CONTROLS_TITLE_GAP + besideMenu : 0,
  );
  const text = headerLayout({
    title,
    titleStyle,
    subtitleLines,
    subtitleStyle,
  });
  if (!controls) {
    return { subtitleLines, textTop: 0, height: text.height, placed: null };
  }

  let textTop = 0;
  let top = text.height > 0 ? text.height + CONTROLS_ROW_GAP : 0;
  if (isBeside) {
    const lineCenter = text.titleLineHeight - HALF_CAP_HEIGHT * fontSize;
    textTop = Math.max(0, controls.height / 2 - lineCenter);
    top = textTop + lineCenter - controls.height / 2;
  }
  const insetRight = top < MENU_CORNER_HEIGHT ? besideMenu : 0;
  const placed: PlacedControls = {
    top,
    insetRight,
    menuCenter: insetRight > 0 ? top + controls.height / 2 : undefined,
  };
  return {
    subtitleLines,
    textTop,
    height: Math.max(textTop + text.height, top + controls.height),
    placed,
  };
}

/** `style` over `defaults`, which also stand in for its `undefined` fields. */
export function mergeTextStyle<Defaults extends TitleStyle>(
  defaults: Defaults,
  style: TitleStyle | undefined,
): Defaults & TitleStyle {
  const given = Object.entries(style ?? {}).filter(
    ([, value]) => value !== undefined,
  );
  return { ...defaults, ...Object.fromEntries(given) };
}

/** `text` wrapped to `width`, measured in the font it draws in. */
export function wrapStyledText(
  text: string | undefined,
  options: {
    width: number;
    fontSize: number;
    fontWeight: number | string;
    fontFamily: string;
  },
): string[] {
  if (!text) return [];
  const { width, fontSize, fontWeight, fontFamily } = options;
  const font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  return wrapText(text, width, (line) =>
    textWidthOrEstimate(line, font, fontSize),
  );
}

/** The x and `text-anchor` that align text against the plot bounds. */
export function alignedText(
  align: TitleStyle["align"],
  bounds: ChartBounds,
  leftX: number = bounds.left,
): { x: number; anchor: "start" | "middle" | "end" } {
  if (align === "center") {
    return { x: bounds.left + bounds.width / 2, anchor: "middle" };
  }
  if (align === "right") return { x: bounds.right, anchor: "end" };
  return { x: leftX, anchor: "start" };
}

/**
 * Estimated character width at font-size 11 used by inline-legend
 * measurement. Matches the value used by LineChart's area-section labels
 * so wrapping behaves consistently across the chart's text overlays.
 */
const LEGEND_CHAR_WIDTH = 7;
/** X offset of legend text from the start of its row slot. */
export const LEGEND_TEXT_INDENT = 18;
/** Horizontal gap between adjacent legend items on the same row. */
const LEGEND_ITEM_GAP = 16;

/**
 * Extra space added around the chart's standard layout. A number applies
 * the same amount to all four sides; an object lets you pad sides
 * independently (e.g. `{ top: 24 }` to make room for annotations above
 * the plot). Named to match Altair's `padding` (outer view padding).
 */
export type ChartPadding =
  | number
  | {
      top?: number;
      right?: number;
      bottom?: number;
      left?: number;
    };

export interface ChartPaddingOptions {
  title: () => string | undefined;
  titleStyle?: () => TitleStyle | undefined;
  subtitle?: () => string | undefined;
  subtitleStyle?: () => TitleStyle | undefined;
  note?: () => string | undefined;
  noteStyle?: () => TitleStyle | undefined;
  /** Font the subtitle and note are measured in to wrap them. */
  fontFamily?: () => string;
  /** The chart's `controls` slot (`useChartControls`). */
  controls?: () => HeaderControls | null;
  xLabel: () => string | undefined;
  yLabel: () => string | undefined;
  /**
   * Labels for the inline legend items, in render order. Empty array
   * (or omitted) means no legend strip. Drives both row-count for
   * reserving top padding and per-item wrap positions. An item that is
   * not a swatch plus label (a color-scale ramp) gives its full `width`.
   */
  inlineLegendLabels: () => readonly InlineLegendLabel[];
  /** Side of the plot the legend strip sits on. Defaults to `"top"`. */
  legendPosition?: () => "top" | "bottom" | undefined;
  /** Item flow within the strip. Defaults to `"inline"`. */
  legendLayout?: () => LegendLayout | undefined;
  /**
   * Pixels added under the legend's last row for an item that hangs
   * below it (a color scale's middle label). 0 without a legend.
   */
  legendExtraHeight?: () => number;
  width: () => number;
  /**
   * Width of the chart in view, when a scrolling plot draws wider than
   * its container. The subtitle and note wrap to it. Defaults to `width`.
   */
  viewportWidth?: () => number;
  height: () => number;
  /**
   * Height the chart adds below `height` (LineChart's area-section
   * labels). A bottom legend and the note sit under that, at the svg's
   * real bottom.
   */
  extraBelowHeight?: () => number;
  /** Extra pixels added on top of the standard axis spacing. */
  extraPadding?: () => ChartPadding | undefined;
  /** Replaces the standard left padding, before `extraPadding`. */
  leftPadding?: () => number | undefined;
  /** Least top and bottom padding, to line the plot up with its neighbors. */
  minVerticalPadding?: () => { top: number; bottom: number } | undefined;
}

/** A legend item's label, or the full pixel width of a custom item. */
export type InlineLegendLabel = string | { width: number };

/** Position of a single legend item within the legend strip. */
export interface PositionedLegendItem {
  /** X offset relative to `padding.left`. */
  x: number;
  /** Row index, 0-based. */
  row: number;
  /** Estimated width of the item, for hover targets. */
  width: number;
}

/**
 * Join legend items with their wrapped pixel positions (from
 * `inlineLegendLayout`). `x` is the left edge of the indicator anchored
 * at `padLeft`; `y` is the center of the row starting at `baseY`;
 * `width` is the estimated item width.
 */
export function positionLegendItems<T extends object>(
  items: readonly T[],
  positions: readonly PositionedLegendItem[],
  padLeft: number,
  baseY: number,
): (T & { x: number; y: number; width: number })[] {
  return items.map((item, i) => {
    const pos = positions[i];
    return {
      ...item,
      x: padLeft + pos.x,
      y: baseY + pos.row * INLINE_LEGEND_ROW_HEIGHT,
      width: pos.width,
    };
  });
}

/** A `ChartPadding` as four numbers, zero where unset. */
export function resolvePadding(p: ChartPadding | undefined) {
  if (p == null) return { top: 0, right: 0, bottom: 0, left: 0 };
  if (typeof p === "number") return { top: p, right: p, bottom: p, left: p };
  return {
    top: p.top ?? 0,
    right: p.right ?? 0,
    bottom: p.bottom ?? 0,
    left: p.left ?? 0,
  };
}

/**
 * Estimated rendered width (in px) of a single legend item — indicator,
 * text, and surrounding spacing. Used to flow items into rows.
 */
function estimateLegendItemWidth(label: InlineLegendLabel): number {
  return typeof label === "string"
    ? LEGEND_TEXT_INDENT + label.length * LEGEND_CHAR_WIDTH
    : label.width;
}

/**
 * Equal columns as wide as the widest item: as many as fit `available`
 * (never fewer than one), or exactly `columns` when given, which may run
 * past the plot width. Items fill row by row.
 */
function gridLegendLayout(
  widths: readonly number[],
  available: number,
  columns: number | undefined,
): { positions: PositionedLegendItem[]; rowCount: number } {
  const colWidth = Math.max(...widths);
  const pitch = colWidth + LEGEND_ITEM_GAP;
  const fit = Math.floor((available + LEGEND_ITEM_GAP) / pitch);
  const cols = Math.max(
    1,
    Math.min(widths.length, Math.floor(columns ?? fit) || 1),
  );
  const positions = widths.map((width, i) => ({
    x: (i % cols) * pitch,
    row: Math.floor(i / cols),
    width,
  }));
  return { positions, rowCount: Math.ceil(widths.length / cols) };
}

/** Flows legend items into rows `available` pixels wide. */
export function layoutLegend(
  labels: readonly InlineLegendLabel[],
  available: number,
  layout: LegendLayout = "inline",
): { positions: PositionedLegendItem[]; rowCount: number } {
  if (labels.length === 0) return { positions: [], rowCount: 0 };
  if (layout !== "inline") {
    return gridLegendLayout(
      labels.map(estimateLegendItemWidth),
      available,
      typeof layout === "object" ? layout.columns : undefined,
    );
  }
  const positions: PositionedLegendItem[] = [];
  let row = 0;
  let x = 0;
  for (const label of labels) {
    const w = estimateLegendItemWidth(label);
    // Wrap to a new row when the item won't fit, except when we're
    // already at row-start (`x === 0`): a single oversized label gets
    // its own row instead of triggering an infinite-wrap loop.
    if (x > 0 && x + w > available) {
      row++;
      x = 0;
    }
    positions.push({ x, row, width: w });
    x += w + LEGEND_ITEM_GAP;
  }
  return { positions, rowCount: row + 1 };
}

/**
 * Computes the standard chart padding (top/right/bottom/left) and the
 * derived inner plotting region (innerW, innerH). Shared by LineChart
 * and BarChart so the axis label spacing and inline legend strip stay
 * consistent. `extraPadding` adds extra space outside the plot — useful
 * for annotations that need to extend past the data area without
 * clipping.
 *
 * The inline legend wraps to multiple rows when items don't fit in the
 * available width; `padding.top` (or `padding.bottom` with
 * `legendPosition: "bottom"`) grows by `INLINE_LEGEND_ROW_HEIGHT` per row
 * so the plot stays clear of the legend strip.
 */
export function useChartPadding(opts: ChartPaddingOptions) {
  // Horizontal padding is computed first because `innerW` depends only
  // on left/right (not on legend row count). Splitting padding this way
  // keeps the legend layout — which depends on `innerW` — out of the
  // reactivity cycle for left/right.
  const horizontalPadding = computed(() => {
    const extra = resolvePadding(opts.extraPadding?.());
    return {
      left:
        (opts.leftPadding?.() ??
          (opts.yLabel()
            ? CARTESIAN_LEFT_PADDING.withYLabel
            : CARTESIAN_LEFT_PADDING.plain)) + extra.left,
      right: CARTESIAN_RIGHT_PADDING + extra.right,
    };
  });

  const innerW = computed(
    () =>
      opts.width() -
      horizontalPadding.value.left -
      horizontalPadding.value.right,
  );

  const inlineLegendLayout = computed(() =>
    layoutLegend(
      opts.inlineLegendLabels(),
      Math.max(0, innerW.value),
      opts.legendLayout?.(),
    ),
  );

  /**
   * The plot's width in view: less than `innerW` when a scrolling plot
   * draws wider than its container.
   */
  const textWidth = computed(() => {
    const scrolledOut = Math.max(
      0,
      opts.width() - (opts.viewportWidth?.() ?? opts.width()),
    );
    return innerW.value - scrolledOut;
  });

  const fontFamily = () => opts.fontFamily?.() ?? "sans-serif";
  const header = computed(() =>
    headerWithControls({
      title: opts.title(),
      titleStyle: opts.titleStyle?.(),
      subtitleStyle: opts.subtitleStyle?.(),
      wrapSubtitle: (reserved) =>
        wrapStyledText(opts.subtitle?.(), {
          ...mergeTextStyle(SUBTITLE_DEFAULTS, opts.subtitleStyle?.()),
          width: textWidth.value - reserved,
          fontFamily: fontFamily(),
        }),
      controls: opts.controls?.() ?? null,
      width: textWidth.value,
      paddingRight: horizontalPadding.value.right,
      fontFamily: fontFamily(),
    }),
  );
  const subtitleLines = computed(() => header.value.subtitleLines);
  const noteLines = computed(() =>
    wrapStyledText(opts.note?.(), {
      ...mergeTextStyle(NOTE_DEFAULTS, opts.noteStyle?.()),
      width: textWidth.value,
      fontFamily: fontFamily(),
    }),
  );

  // Height of the title, subtitle and controls in px. `\n` in the title creates
  // additional lines, each adding `titleStyle.lineHeight` (default 18).
  // With neither, reserve a small top margin so the plot doesn't hug the
  // top edge.
  const titleHeight = computed(() => {
    const { height } = header.value;
    return height === 0 ? 10 : height + TITLE_BOTTOM_GAP;
  });

  const legendAtBottom = computed(() => opts.legendPosition?.() === "bottom");
  const legendHeight = computed(() => {
    const rows = inlineLegendLayout.value.rowCount;
    if (rows === 0) return 0;
    return rows * INLINE_LEGEND_ROW_HEIGHT + (opts.legendExtraHeight?.() ?? 0);
  });
  const noteHeight = computed(() => {
    const lineCount = noteLines.value.length;
    if (lineCount === 0) return 0;
    const lineHeight =
      opts.noteStyle?.()?.lineHeight ?? NOTE_DEFAULTS.lineHeight;
    return NOTE_TOP_GAP + lineCount * lineHeight;
  });
  /**
   * Height kept at the svg's bottom edge for a legend under the plot and
   * the note beneath it. The x-axis label and anything else drawn against
   * the bottom edge moves up by this much.
   */
  const footerHeight = computed(
    () => (legendAtBottom.value ? legendHeight.value : 0) + noteHeight.value,
  );

  /** Top and bottom padding this chart needs for itself. */
  const verticalPadding = computed(() => {
    const extra = resolvePadding(opts.extraPadding?.());
    const topLegend = legendAtBottom.value ? 0 : legendHeight.value;
    return {
      top: titleHeight.value + topLegend + extra.top,
      bottom:
        (opts.xLabel()
          ? CARTESIAN_BOTTOM_PADDING.withXLabel
          : CARTESIAN_BOTTOM_PADDING.plain) +
        footerHeight.value +
        extra.bottom,
    };
  });

  const padding = computed(() => {
    const { top, bottom } = verticalPadding.value;
    const least = opts.minVerticalPadding?.();
    return {
      top: Math.max(top, least?.top ?? 0),
      bottom: Math.max(bottom, least?.bottom ?? 0),
      left: horizontalPadding.value.left,
      right: horizontalPadding.value.right,
    };
  });

  // Y-center of the first inline-legend row. On top it sits at the top of
  // the padding band (just below any title), so any user-supplied
  // `extraPadding.top` becomes empty room between the legend and the
  // plot; at the bottom it fills the last rows of the svg above the note,
  // under the x-axis label. Subsequent rows are offset by
  // `INLINE_LEGEND_ROW_HEIGHT`.
  const legendY = computed(() => {
    if (!legendAtBottom.value) {
      return titleHeight.value + INLINE_LEGEND_ROW_HEIGHT / 2;
    }
    const svgBottom = opts.height() + (opts.extraBelowHeight?.() ?? 0);
    return svgBottom - footerHeight.value + INLINE_LEGEND_ROW_HEIGHT / 2;
  });

  const innerH = computed(
    () => opts.height() - padding.value.top - padding.value.bottom,
  );
  // Pixel-space rect of the plot area. Single source of truth for any
  // consumer that needs to span the full plot (e.g. rule annotations,
  // background fills, clip paths).
  const bounds = computed(() => {
    const p = padding.value;
    return {
      left: p.left,
      top: p.top,
      right: p.left + innerW.value,
      bottom: p.top + innerH.value,
      width: innerW.value,
      height: innerH.value,
    };
  });
  // The bounds the title, subtitle and note align against: the part of
  // the plot in view, so centered or right-aligned text stays on screen.
  const textBounds = computed(() => ({
    ...bounds.value,
    right: bounds.value.left + textWidth.value,
    width: textWidth.value,
  }));
  return {
    padding,
    verticalPadding,
    legendY,
    footerHeight,
    header,
    subtitleLines,
    noteLines,
    inlineLegendLayout,
    innerW,
    innerH,
    bounds,
    textBounds,
  };
}

export type ChartBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};
