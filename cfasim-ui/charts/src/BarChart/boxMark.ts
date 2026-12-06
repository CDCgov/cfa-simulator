import type { BoxStats } from "@cfasim-ui/shared";

/** Share of the box's width its whisker caps span. */
const CAP_RATIO = 0.5;

/** Whether an entry of a series' `box` has a box to draw. */
export function isDrawableBox(
  box: BoxStats | null | undefined,
): box is BoxStats {
  return (
    box != null && isFinite(box.q1) && isFinite(box.median) && isFinite(box.q3)
  );
}

/**
 * Every value a box reaches on the value axis: its quartiles, finite
 * whisker ends, and outliers.
 */
export function visitBoxValues(
  box: BoxStats,
  visit: (value: number) => void,
): void {
  visit(box.q1);
  visit(box.median);
  visit(box.q3);
  if (isFinite(box.lower)) visit(box.lower);
  if (isFinite(box.upper)) visit(box.upper);
  for (const outlier of box.outliers ?? []) {
    if (isFinite(outlier)) visit(outlier);
  }
}

export interface BoxGeometry {
  /** The q1 to q3 box. */
  rect: { x: number; y: number; width: number; height: number };
  median: { x1: number; y1: number; x2: number; y2: number };
  /** Both whisker stems and their caps, as one path. Empty with no whiskers. */
  whiskerPath: string;
  outliers: { x: number; y: number }[];
}

/**
 * Pixel geometry of one box. `start` and `size` place it across the
 * categorical axis; `valuePixel` maps a value to its value-axis pixel.
 */
export function boxGeometry(opts: {
  box: BoxStats;
  start: number;
  size: number;
  valuePixel: (value: number) => number;
  vertical: boolean;
}): BoxGeometry {
  const { box, start, size, valuePixel, vertical } = opts;
  const center = start + size / 2;
  const capStart = center - (size * CAP_RATIO) / 2;
  const capEnd = center + (size * CAP_RATIO) / 2;
  // A point from its categorical- and value-axis pixels.
  const point = (categoricalPx: number, valuePx: number) =>
    vertical ? `${categoricalPx},${valuePx}` : `${valuePx},${categoricalPx}`;

  const q1Px = valuePixel(box.q1);
  const q3Px = valuePixel(box.q3);
  const medianPx = valuePixel(box.median);
  const boxLow = Math.min(q1Px, q3Px);
  const boxSize = Math.abs(q3Px - q1Px);

  let whiskerPath = "";
  const whisker = (end: number, boxEdgePx: number) => {
    if (!isFinite(end)) return;
    const endPx = valuePixel(end);
    if (endPx === boxEdgePx) return;
    whiskerPath +=
      `M${point(center, boxEdgePx)}L${point(center, endPx)}` +
      `M${point(capStart, endPx)}L${point(capEnd, endPx)}`;
  };
  whisker(box.lower, q1Px);
  whisker(box.upper, q3Px);

  const outliers: BoxGeometry["outliers"] = [];
  for (const outlier of box.outliers ?? []) {
    if (!isFinite(outlier)) continue;
    const px = valuePixel(outlier);
    outliers.push(vertical ? { x: center, y: px } : { x: px, y: center });
  }

  if (vertical) {
    return {
      rect: { x: start, y: boxLow, width: size, height: boxSize },
      median: { x1: start, y1: medianPx, x2: start + size, y2: medianPx },
      whiskerPath,
      outliers,
    };
  }
  return {
    rect: { x: boxLow, y: start, width: boxSize, height: size },
    median: { x1: medianPx, y1: start, x2: medianPx, y2: start + size },
    whiskerPath,
    outliers,
  };
}

/**
 * A value extent widened by 5% at each end (in log space on a log
 * axis), without crossing zero. Boxes have no baseline to rest on, so
 * this keeps whisker caps and outliers off the plot edges.
 */
export function padBoxExtent(
  min: number,
  max: number,
  scaleType: "linear" | "log",
): { min: number; max: number } {
  if (!isFinite(min) || !isFinite(max)) return { min, max };
  if (scaleType === "log") {
    if (min <= 0) return { min, max };
    const factor = max > min ? Math.pow(max / min, 0.05) : 1.1;
    return { min: min / factor, max: max * factor };
  }
  const pad = max > min ? (max - min) * 0.05 : Math.abs(min) * 0.05 || 0.5;
  const paddedMin = min >= 0 ? Math.max(0, min - pad) : min - pad;
  const paddedMax = max <= 0 ? Math.min(0, max + pad) : max + pad;
  return { min: paddedMin, max: paddedMax };
}
