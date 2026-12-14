import { describe, it, expect } from "vitest";
import {
  layoutPoints,
  maxPointValue,
  pointAt,
  pointRadiusPx,
  sizeLegendValues,
  type MapPoint,
} from "./pointLayout.js";

const identityProject = (coord: [number, number]): [number, number] | null =>
  coord[0] < 0 ? null : [coord[0], coord[1]];
const identity = { k: 1, x: 0, y: 0 };

function layout(
  points: MapPoint[],
  radii: number[],
  transform = identity,
  viewScale = 1,
) {
  return layoutPoints(points, identityProject, transform, {
    width: 1000,
    height: 600,
    viewScale,
    radiusPx: (index) => radii[index],
  });
}

describe("point sizes", () => {
  it("scales radius by area, with a floor and a fixed maximum", () => {
    const scale = { maxRadius: 40, minRadius: 3 };
    expect(pointRadiusPx(400, scale, 400)).toBe(40);
    expect(pointRadiusPx(100, scale, 400)).toBe(20);
    expect(pointRadiusPx(1, scale, 400)).toBe(3);
    expect(pointRadiusPx(undefined, scale, 400)).toBe(3);
    // The scale's own maxValue wins, and larger values stop at maxRadius.
    expect(pointRadiusPx(100, { ...scale, maxValue: 100 }, 400)).toBe(40);
    expect(pointRadiusPx(900, { ...scale, maxValue: 100 }, 400)).toBe(40);
    // A number is the radius of every point; nothing set is the default.
    expect(pointRadiusPx(100, 7, 400)).toBe(7);
    expect(pointRadiusPx(100, undefined, 400)).toBe(4);

    expect(
      maxPointValue([
        { coordinates: [0, 0], value: 3 },
        { coordinates: [0, 0] },
        { coordinates: [0, 0], value: 12 },
        { coordinates: [0, 0], value: Infinity },
      ]),
    ).toBe(12);
  });

  it("picks round legend values, whole ones for whole data", () => {
    expect(sizeLegendValues(414)).toEqual([200, 50, 10]);
    expect(sizeLegendValues(100)).toEqual([100, 20, 5]);
    expect(sizeLegendValues(3)).toEqual([2]);
    expect(sizeLegendValues(0.8)).toEqual([0.5, 0.1, 0.02]);
    expect(sizeLegendValues(0)).toEqual([]);
  });
});

describe("layoutPoints", () => {
  it("draws largest first, applies the zoom to positions only, and keeps off-screen points", () => {
    const points: MapPoint[] = [
      { coordinates: [100, 100] },
      { coordinates: [200, 100] },
      { coordinates: [-1, 0] },
      { coordinates: [5000, 100] },
    ];
    const placed = layout(points, [5, 20, 5, 5], { k: 2, x: 10, y: 0 }, 0.5);
    // The unprojectable point is gone; the off-screen one stays, so the
    // set of circles does not change as the map pans.
    expect(placed.map((p) => p.index)).toEqual([1, 0, 3]);
    expect(placed[0]).toMatchObject({ x: 410, y: 200, radius: 40 });
    expect(placed[1]).toMatchObject({ x: 210, y: 200, radius: 10 });
  });

  it("labels inside a circle that fits the name, beside one that does not, and drops a label with no room", () => {
    const points: MapPoint[] = [
      { name: "Big", coordinates: [300, 300], label: true },
      { name: "Small", coordinates: [600, 300], label: true },
      { name: "Unlabeled", coordinates: [700, 300] },
      // Against the left edge, with labeled neighbors on every other side.
      { name: "A long name with no room", coordinates: [4, 100], label: true },
      { name: "Above", coordinates: [4, 80], label: true },
      { name: "Below", coordinates: [4, 120], label: true },
      { name: "Right", coordinates: [20, 100], label: true },
    ];
    const placed = layout(points, [40, 4, 4, 4, 4, 4, 4]);
    const labelOf = (index: number) =>
      placed.find((p) => p.index === index)!.label;

    expect(labelOf(0)).toEqual({ x: 300, y: 300, anchor: "middle" });
    expect(labelOf(1)).toMatchObject({ anchor: "start", y: 300 });
    expect(labelOf(1)!.x).toBeGreaterThan(604);
    expect(labelOf(2)).toBeNull();
    expect(labelOf(3)).toBeNull();
  });
});

describe("pointAt", () => {
  it("returns the smallest circle under the pointer, with slop for small dots", () => {
    const points: MapPoint[] = [
      { coordinates: [300, 300] },
      { coordinates: [310, 300] },
      { coordinates: [600, 300] },
    ];
    const placed = layout(points, [50, 5, 2]);
    expect(pointAt(placed, 311, 301)!.index).toBe(1);
    expect(pointAt(placed, 280, 300)!.index).toBe(0);
    expect(pointAt(placed, 604, 300)).toBeNull();
    expect(pointAt(placed, 604, 300, 3)!.index).toBe(2);
    expect(pointAt(placed, 800, 300, 3)).toBeNull();
  });
});
