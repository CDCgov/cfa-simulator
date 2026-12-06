import { describe, it, expect } from "vitest";
import { dotShapePath, lineDashArray } from "./lineMark.js";

/** Area enclosed by a `dotShapePath`, by the shoelace formula. */
function polygonArea(path: string): number {
  const square = path.match(/^M([-\d.]+),([-\d.]+)h([-\d.]+)v([-\d.]+)/);
  if (square) return Number(square[3]) * Number(square[4]);
  const corners = [...path.matchAll(/[ML]([-\d.]+),([-\d.]+)/g)].map(
    (match) => [Number(match[1]), Number(match[2])],
  );
  let twiceArea = 0;
  for (let i = 0; i < corners.length; i++) {
    const [x1, y1] = corners[i];
    const [x2, y2] = corners[(i + 1) % corners.length];
    twiceArea += x1 * y2 - x2 * y1;
  }
  return Math.abs(twiceArea) / 2;
}

describe("lineDashArray", () => {
  it("prefers dash over dashed and falls back to the chart's pattern", () => {
    expect(lineDashArray({}, "6 3")).toBeUndefined();
    expect(lineDashArray({ dashed: true }, "6 3")).toBe("6 3");
    expect(lineDashArray({ dashed: true, dash: "2 4" }, "6 3")).toBe("2 4");
    expect(lineDashArray({ dash: 5 }, "6 3")).toBe("5");
    expect(lineDashArray({ dash: [8, 3, 2, 3] }, "6 3")).toBe("8 3 2 3");
    expect(lineDashArray({ dashed: true, dash: "" }, "6 3")).toBe("6 3");
  });
});

describe("dotShapePath", () => {
  it("leaves circles to <circle> and centers the other shapes", () => {
    expect(dotShapePath(undefined, 10, 10, 4)).toBeUndefined();
    expect(dotShapePath("circle", 10, 10, 4)).toBeUndefined();
    // Diamond and triangle start at their top point, above the center.
    expect(dotShapePath("diamond", 10, 20, 4)).toMatch(/^M10,15L15,20/);
    expect(dotShapePath("triangle", 10, 20, 4)).toMatch(/^M10,13\.79L/);
    expect(dotShapePath("square", 10, 20, 4)).toBe(
      "M6.44,16.44h7.12v7.12h-7.12Z",
    );
  });

  it("turns triangles and the cross, and sizes every shape to the circle's area", () => {
    // Each triangle starts at the corner it points with.
    expect(dotShapePath("triangle-down", 10, 20, 4)).toMatch(/^M10,26\.21L/);
    expect(dotShapePath("triangle-right", 10, 20, 4)).toMatch(/^M16\.21,20L/);
    expect(dotShapePath("triangle-left", 10, 20, 4)).toMatch(/^M3\.79,20L/);
    expect(dotShapePath("cross", 10, 20, 4)).toMatch(
      /^M5\.25,18\.42L8\.42,18\.42L8\.42,15\.25L/,
    );
    // The x is the cross turned 45 degrees: its arms end on the diagonals.
    expect(dotShapePath("x", 10, 20, 4)).toMatch(/^M7\.76,15\.52L10,17\.76L/);
    expect(dotShapePath("star", 10, 20, 4)).toMatch(/^M10,13\.31L/);

    const circleArea = Math.PI * 4 * 4;
    const shapes = [
      "square",
      "diamond",
      "triangle",
      "triangle-down",
      "triangle-left",
      "triangle-right",
      "cross",
      "x",
      "star",
    ] as const;
    for (const shape of shapes) {
      const area = polygonArea(dotShapePath(shape, 0, 0, 4)!);
      expect(area / circleArea, shape).toBeCloseTo(1, 1);
    }
  });
});
