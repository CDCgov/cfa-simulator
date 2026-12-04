import { describe, it, expect } from "vitest";
import { dotShapePath, lineDashArray } from "./lineMark.js";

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
});
