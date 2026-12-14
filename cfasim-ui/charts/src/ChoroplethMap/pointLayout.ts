// Pure layout for the ChoroplethMap points layer: radius scaling, projection,
// draw order, label placement and hit testing. Free of Vue and the DOM, like
// cityLayout, and in the same canonical coordinate space.

import {
  boxFor,
  estimateTextWidth,
  rectsOverlap,
  within,
  LINE_HEIGHT,
  type LabelRect,
  type PlacedLabel,
  type ZoomTransformLike,
} from "./cityLayout.js";

/** How a point is painted. Every color accepts any CSS color. */
export interface PointStyle {
  fill?: string;
  /** 0 draws a hollow ring. */
  fillOpacity?: number;
  /** Defaults to the fill color. */
  stroke?: string;
  /** Ring width in CSS px, constant at any zoom. */
  strokeWidth?: number;
}

/** A point drawn over the map. Its own style keys win over its category's. */
export interface MapPoint extends PointStyle {
  /** Identifies the point in events. Defaults to its index in `points`. */
  id?: string;
  /** `[longitude, latitude]`. */
  coordinates: [number, number];
  /** Sizes the circle when `pointSize` is a scale; shown in the tooltip. */
  value?: number;
  /** Shown in the tooltip and read as the point's accessible name. */
  name?: string;
  /** A `pointCategories[].value`: styles the point and names its group. */
  category?: string;
  /**
   * Draw `name` on the map: inside the circle when it fits, otherwise
   * beside it. A label with no free position is dropped.
   */
  label?: boolean;
}

/** A group of points sharing a style and a legend entry. */
export interface PointCategory extends PointStyle {
  /** Matches `MapPoint.category`. */
  value: string;
  /** Legend and accessible-name text. Defaults to `value`. */
  label?: string;
}

/**
 * Sizes each point by its `value`, proportional in area: a value four times
 * larger draws a circle twice as wide.
 */
export interface PointSizeScale {
  /** Radius in CSS px of a point at `maxValue`. Default 24. */
  maxRadius?: number;
  /** Smallest radius drawn, in CSS px. Default 2. */
  minRadius?: number;
  /** The value drawn at `maxRadius`. Default: the largest `value`. */
  maxValue?: number;
  /**
   * Values the legend draws a circle for. Default: three round values up
   * to the largest. `false` leaves the sizes out of the legend.
   */
  legend?: number[] | false;
  /** Text beside the legend's circles, such as "Cases". */
  legendTitle?: string;
}

export const DEFAULT_POINT_RADIUS = 4;
const DEFAULT_MAX_RADIUS = 24;
const DEFAULT_MIN_RADIUS = 2;

/** The largest finite `value` among the points, or 0. */
export function maxPointValue(points: readonly MapPoint[]): number {
  let max = 0;
  for (const point of points) {
    if (Number.isFinite(point.value) && point.value! > max) max = point.value!;
  }
  return max;
}

/**
 * A point's radius in CSS px. `size` is a constant radius, or a scale
 * resolved against `maxValue` (the scale's own `maxValue` wins).
 */
export function pointRadiusPx(
  value: number | undefined,
  size: number | PointSizeScale | undefined,
  maxValue: number,
): number {
  if (size == null) return DEFAULT_POINT_RADIUS;
  if (typeof size === "number") return size;
  const maxRadius = size.maxRadius ?? DEFAULT_MAX_RADIUS;
  const minRadius = size.minRadius ?? DEFAULT_MIN_RADIUS;
  const top = size.maxValue ?? maxValue;
  if (typeof value !== "number" || !(value > 0) || !(top > 0)) return minRadius;
  return Math.max(minRadius, maxRadius * Math.sqrt(Math.min(value / top, 1)));
}

/** The largest of 1, 2 or 5 times a power of ten that is at most `value`. */
function roundDown(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const lead = value / magnitude;
  return (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * magnitude;
}

/** Three round values for a size legend, largest first. */
export function sizeLegendValues(maxValue: number): number[] {
  if (!(maxValue > 0)) return [];
  const top = roundDown(maxValue);
  const values = [top, roundDown(top / 4), roundDown(top / 20)];
  // Whole-number data reads oddly with a fractional circle under it.
  const whole = Number.isInteger(maxValue)
    ? values.filter((v) => v >= 1)
    : values;
  return [...new Set(whole)];
}

/** A point resolved to canonical coordinates. */
export interface PlacedPoint {
  /** Index into the `points` passed to `layoutPoints`. */
  index: number;
  x: number;
  y: number;
  /** Radius in canonical units. */
  radius: number;
  /** Null when the point asks for no label or none could be placed. */
  label: PlacedLabel | null;
}

export interface PointLayoutOptions {
  /** Canonical viewport size. */
  width: number;
  height: number;
  /** Rendered px per canonical unit. */
  viewScale: number;
  /** Radius in CSS px of the point at `index`. */
  radiusPx: (index: number) => number;
  /** Label font size in px. */
  labelPx?: number;
  /** Gap between a circle's edge and its label in px. */
  gapPx?: number;
}

// A circle is an obstacle for other points' labels only near its center, so
// a large circle doesn't push every label around it off the map.
const OBSTACLE_PX = 6;

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Project and place the points. Returns every projectable point, largest
 * first, so small circles draw over large ones and stay reachable. The set
 * and its order depend only on the points and the projection, not on the
 * zoom, so the caller can keep one element per point across frames.
 */
export function layoutPoints(
  points: readonly MapPoint[],
  project: (lngLat: [number, number]) => [number, number] | null,
  transform: ZoomTransformLike,
  options: PointLayoutOptions,
): PlacedPoint[] {
  const { width, height, radiusPx, labelPx = 11, gapPx = 3 } = options;
  const vs = options.viewScale || 1;

  const placed: PlacedPoint[] = [];
  points.forEach((point, index) => {
    const p = project(point.coordinates);
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
    placed.push({
      index,
      x: round(transform.k * p[0] + transform.x),
      y: round(transform.k * p[1] + transform.y),
      radius: round(radiusPx(index) / vs),
      label: null,
    });
  });
  placed.sort((a, b) => b.radius - a.radius || a.index - b.index);

  const labelH = (labelPx * LINE_HEIGHT) / vs;
  const gap = gapPx / vs;
  const obstacle = OBSTACLE_PX / vs;
  const obstacles: LabelRect[] = placed.map((p) => {
    const half = Math.min(p.radius, obstacle);
    return { x0: p.x - half, y0: p.y - half, x1: p.x + half, y1: p.y + half };
  });
  const labelBoxes: LabelRect[] = [];

  placed.forEach((p, placedIndex) => {
    const point = points[p.index];
    if (!point.label || !point.name) return;
    const onScreen =
      p.x + p.radius >= 0 &&
      p.x - p.radius <= width &&
      p.y + p.radius >= 0 &&
      p.y - p.radius <= height;
    if (!onScreen) return;
    const w = estimateTextWidth(point.name, labelPx) / vs;
    const r = p.radius;
    // Inside when the text box fits the circle at its corners, then to
    // the right, left, above and below.
    const fitsInside = Math.hypot(w / 2, labelH / 2) + gap <= r;
    const candidates: PlacedLabel[] = [
      { x: p.x + r + gap, y: p.y, anchor: "start" },
      { x: p.x - r - gap, y: p.y, anchor: "end" },
      { x: p.x, y: p.y - r - gap - labelH / 2, anchor: "middle" },
      { x: p.x, y: p.y + r + gap + labelH / 2, anchor: "middle" },
    ];
    if (fitsInside) candidates.unshift({ x: p.x, y: p.y, anchor: "middle" });
    for (const candidate of candidates) {
      const inside = fitsInside && candidate === candidates[0];
      const box = boxFor(candidate.x, candidate.y, w, labelH, candidate.anchor);
      const free =
        within(box, width, height) &&
        !labelBoxes.some((other) => rectsOverlap(box, other)) &&
        // An inside label sits on its own point's center.
        !obstacles.some(
          (other, i) =>
            !(inside && i === placedIndex) && rectsOverlap(box, other),
        );
      if (!free) continue;
      labelBoxes.push(box);
      p.label = { ...candidate, x: round(candidate.x), y: round(candidate.y) };
      return;
    }
  });

  return placed;
}

/**
 * The point under canonical (`x`, `y`): the smallest circle containing it,
 * which is the one drawn on top. `slop` (canonical units) widens every
 * circle so a small dot is still an easy target.
 */
export function pointAt(
  placed: readonly PlacedPoint[],
  x: number,
  y: number,
  slop = 0,
): PlacedPoint | null {
  for (let i = placed.length - 1; i >= 0; i--) {
    const p = placed[i];
    if (Math.hypot(x - p.x, y - p.y) <= p.radius + slop) return p;
  }
  return null;
}
