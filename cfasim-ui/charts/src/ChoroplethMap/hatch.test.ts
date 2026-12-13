import { describe, it, expect } from "vitest";
import { hatchPath } from "./hatch.js";

function segments(d: string): number[][] {
  return d
    .split("M")
    .filter(Boolean)
    .map((segment) => segment.split(/[L,]/).map(Number));
}

describe("hatchPath", () => {
  it("covers a rect with parallel lines on a lattice shared across rects", () => {
    const lines = segments(
      hatchPath({ x0: 0, y0: 0, x1: 100, y1: 100 }, 10, 45),
    );
    // The square's diagonal crosses 100√2 / 10 lines, plus the one at 0.
    expect(lines).toHaveLength(15);
    for (const [x1, y1, x2, y2] of lines) {
      // 45° counterclockwise on a y-down screen: rising to the right.
      expect(y1 - y2).toBeCloseTo(x2 - x1, 1);
      // Each line lies on x + y = n · 10√2.
      const offset = (x1 + y1) / (10 * Math.SQRT2);
      expect(offset).toBeCloseTo(Math.round(offset), 1);
    }

    const shifted = segments(
      hatchPath({ x0: 37, y0: 5, x1: 90, y1: 61 }, 10, 45),
    );
    for (const [x1, y1] of shifted) {
      const offset = (x1 + y1) / (10 * Math.SQRT2);
      expect(offset).toBeCloseTo(Math.round(offset), 1);
    }

    expect(hatchPath({ x0: 0, y0: 0, x1: 10, y1: 10 }, 5, 0)).toBe(
      "M0,0L10,0M0,5L10,5M0,10L10,10",
    );
    expect(hatchPath({ x0: 0, y0: 0, x1: 10, y1: 10 }, 0, 45)).toBe("");
  });
});
