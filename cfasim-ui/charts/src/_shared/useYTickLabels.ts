import { computed } from "vue";
import { CARTESIAN_LEFT_PADDING } from "./useChartPadding.js";
import { textWidthOrEstimate } from "./xAxis.js";

/** Gap between labels beside the axis and the plot. */
const BESIDE_PLOT_GAP = 6;
/** Gap between labels above their grid lines and the plot. */
const ABOVE_PLOT_GAP = 8;
/** Gap between a label above its grid line and that line. */
const LINE_GAP = 4;
/** Width of a rotated `yLabel` left of labels above their grid lines. */
const Y_LABEL_WIDTH = 22;

/**
 * Places y tick labels `"beside"` the axis or `"above"` their grid lines.
 * Above, they get a strip left of the plot just wide enough for them, which
 * the grid lines run through.
 */
export function useYTickLabels(opts: {
  above: () => boolean;
  /**
   * The labels to make room for. They cannot follow from the plot's height,
   * which follows from its width and so from that room.
   */
  labels: () => readonly string[];
  yLabel: () => string | undefined;
  style: () => { fontSize: number; fontWeight: number | string | undefined };
  fontFamily: () => string;
}) {
  const widestLabel = computed(() => {
    const { fontSize, fontWeight } = opts.style();
    const font = `${fontWeight ?? 400} ${fontSize}px ${opts.fontFamily()}`;
    let widest = 0;
    for (const label of opts.labels()) {
      widest = Math.max(widest, textWidthOrEstimate(label, font, fontSize));
    }
    return Math.ceil(widest);
  });

  /** How far left of the plot the grid lines start. */
  const lineInset = computed(() =>
    opts.above() ? widestLabel.value + ABOVE_PLOT_GAP : 0,
  );

  /** Left padding the chart takes for its y axis. */
  const leftPadding = computed(() => {
    if (opts.above()) {
      return lineInset.value + (opts.yLabel() ? Y_LABEL_WIDTH : 0);
    }
    return opts.yLabel()
      ? CARTESIAN_LEFT_PADDING.withYLabel
      : CARTESIAN_LEFT_PADDING.plain;
  });

  /** Room over the plot for the label of a line at its top. */
  const topRoom = computed(() =>
    opts.above() ? opts.style().fontSize + 2 : 0,
  );

  /** Position attributes of the label for a tick at `tickY`. */
  function labelAttrs(plotLeft: number, tickY: number) {
    if (opts.above()) {
      return {
        x: plotLeft - lineInset.value,
        y: tickY - LINE_GAP,
        "text-anchor": "start",
      };
    }
    return {
      x: plotLeft - BESIDE_PLOT_GAP,
      y: tickY,
      "text-anchor": "end",
      "dominant-baseline": "middle",
    };
  }

  return { lineInset, leftPadding, topRoom, labelAttrs };
}
