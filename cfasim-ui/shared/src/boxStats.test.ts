import { describe, it, expect } from "vitest";
import { boxStats, quantile } from "./boxStats.js";

describe("boxStats", () => {
  it("interpolates quartiles and applies Tukey whiskers with outliers", () => {
    // Unsorted, with non-finite values that must be skipped.
    const stats = boxStats([9, 1, NaN, 3, 2, 8, 4, 7, 5, 6, 40, Infinity]);
    expect(stats).toEqual({
      lower: 1,
      q1: 3.25,
      median: 5.5,
      q3: 7.75,
      upper: 9,
      outliers: [40],
    });
    expect(quantile([4, 1, 3, 2], 0.5)).toBe(2.5);
    expect(quantile([], 0.5)).toBeNaN();
  });

  it("supports IQR multiples, quantile whiskers, and dropping outliers", () => {
    const values = Array.from({ length: 101 }, (_, index) => index);
    const wide = boxStats([...values, 500], { whiskers: 10 })!;
    expect(wide.upper).toBe(500);
    expect(wide.outliers).toEqual([]);

    const central = boxStats(values, { whiskers: [0.05, 0.95] })!;
    expect([central.lower, central.upper]).toEqual([5, 95]);
    expect(central.outliers).toHaveLength(10);

    const range = boxStats([...values, 500], { whiskers: [0, 1] })!;
    expect([range.lower, range.upper]).toEqual([0, 500]);

    expect(
      boxStats(values, { whiskers: [0.05, 0.95], outliers: false })!.outliers,
    ).toEqual([]);
  });

  it("handles a single value and empty input", () => {
    expect(boxStats([7])).toEqual({
      lower: 7,
      q1: 7,
      median: 7,
      q3: 7,
      upper: 7,
      outliers: [],
    });
    expect(boxStats([NaN])).toBeNull();
  });
});
