import { describe, it, expect } from "vitest";
import { boxGeometry, isDrawableBox, padBoxExtent } from "./boxMark.js";

const box = { lower: 1, q1: 2, median: 3, q3: 5, upper: 8, outliers: [10] };
// 10px per unit, flipped like a vertical chart's value axis.
const valuePixel = (value: number) => 100 - value * 10;

describe("boxMark", () => {
  it("lays out a vertical box with centered whiskers, caps, and outliers", () => {
    const geometry = boxGeometry({
      box,
      start: 20,
      size: 40,
      valuePixel,
      vertical: true,
    });
    expect(geometry.rect).toEqual({ x: 20, y: 50, width: 40, height: 30 });
    expect(geometry.median).toEqual({ x1: 20, y1: 70, x2: 60, y2: 70 });
    // Stem from each box edge to its whisker end, then a half-width cap.
    expect(geometry.whiskerPath).toBe(
      "M40,80L40,90M30,90L50,90M40,50L40,20M30,20L50,20",
    );
    expect(geometry.outliers).toEqual([{ x: 40, y: 0 }]);
  });

  it("swaps axes when horizontal and drops whiskers that add nothing", () => {
    const geometry = boxGeometry({
      box: { ...box, lower: 2, upper: NaN, outliers: undefined },
      start: 20,
      size: 40,
      valuePixel: (value) => value * 10,
      vertical: false,
    });
    expect(geometry.rect).toEqual({ x: 20, y: 20, width: 30, height: 40 });
    expect(geometry.median).toEqual({ x1: 30, y1: 20, x2: 30, y2: 60 });
    expect(geometry.whiskerPath).toBe("");
    expect(geometry.outliers).toEqual([]);
  });

  it("rejects entries without finite quartiles", () => {
    expect(isDrawableBox(box)).toBe(true);
    expect(isDrawableBox(null)).toBe(false);
    expect(isDrawableBox({ ...box, q1: NaN })).toBe(false);
  });

  it("pads an extent without crossing zero, in log space on a log axis", () => {
    expect(padBoxExtent(100, 200, "linear")).toEqual({ min: 95, max: 205 });
    expect(padBoxExtent(1, 101, "linear")).toEqual({ min: 0, max: 106 });
    expect(padBoxExtent(-101, -1, "linear")).toEqual({ min: -106, max: 0 });
    expect(padBoxExtent(5, 5, "linear")).toEqual({ min: 4.75, max: 5.25 });
    const log = padBoxExtent(1, 100, "log");
    expect(log.min).toBeCloseTo(10 ** -0.1);
    expect(log.max).toBeCloseTo(10 ** 2.1);
  });
});
