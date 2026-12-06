export interface BoxStatsOptions {
  /**
   * Where the whiskers end. A number is a multiple of the interquartile
   * range: each whisker reaches the furthest value within that distance
   * of the box (Tukey's rule at the default, 1.5). A `[low, high]` pair
   * gives quantiles in 0..1 instead: `[0.05, 0.95]` spans the middle 90%
   * and `[0, 1]` the full range.
   */
  whiskers?: number | readonly [number, number];
  /** Collect the values past the whiskers. Default true. */
  outliers?: boolean;
}

/** A box-and-whisker summary of one group of values. */
export interface BoxStats {
  /** Low whisker end. */
  lower: number;
  /** First quartile: the low edge of the box. */
  q1: number;
  median: number;
  /** Third quartile: the high edge of the box. */
  q3: number;
  /** High whisker end. */
  upper: number;
  /** Values past the whiskers. */
  outliers?: readonly number[];
}

function sortedFinite(values: ArrayLike<number>): Float64Array {
  const finite: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = Number(values[i]);
    if (Number.isFinite(v)) finite.push(v);
  }
  return Float64Array.from(finite).sort();
}

function quantileOfSorted(sorted: ArrayLike<number>, p: number): number {
  const count = sorted.length;
  if (count === 0) return NaN;
  const position = Math.min(1, Math.max(0, p)) * (count - 1);
  const below = Math.floor(position);
  const above = Math.min(count - 1, below + 1);
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
}

/**
 * The `p` quantile (0..1) of `values`, interpolating linearly between the
 * two nearest values (NumPy's default method). Non-finite values are
 * skipped; NaN when none are left.
 */
export function quantile(values: ArrayLike<number>, p: number): number {
  return quantileOfSorted(sortedFinite(values), p);
}

/**
 * Summarize `values` as a box plot entry for `BarChart`'s `box`:
 * `<BarChart :box="groups.map((group) => boxStats(group))" />`.
 * Non-finite values are skipped; null when none are left.
 */
export function boxStats(
  values: ArrayLike<number>,
  opts: BoxStatsOptions = {},
): BoxStats | null {
  const sorted = sortedFinite(values);
  const count = sorted.length;
  if (count === 0) return null;
  const q1 = quantileOfSorted(sorted, 0.25);
  const median = quantileOfSorted(sorted, 0.5);
  const q3 = quantileOfSorted(sorted, 0.75);

  const whiskers = opts.whiskers ?? 1.5;
  let lower = q1;
  let upper = q3;
  if (typeof whiskers === "number") {
    const reach = Math.max(0, whiskers) * (q3 - q1);
    for (let i = 0; i < count; i++) {
      if (sorted[i] >= q1 - reach) {
        lower = Math.min(q1, sorted[i]);
        break;
      }
    }
    for (let i = count - 1; i >= 0; i--) {
      if (sorted[i] <= q3 + reach) {
        upper = Math.max(q3, sorted[i]);
        break;
      }
    }
  } else {
    lower = Math.min(q1, quantileOfSorted(sorted, whiskers[0]));
    upper = Math.max(q3, quantileOfSorted(sorted, whiskers[1]));
  }

  const outliers: number[] = [];
  if (opts.outliers !== false) {
    for (let i = 0; i < count; i++) {
      if (sorted[i] < lower || sorted[i] > upper) outliers.push(sorted[i]);
    }
  }
  return { lower, q1, median, q3, upper, outliers };
}
