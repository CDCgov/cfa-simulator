/**
 * Non-color encodings for line marks: dash patterns and dot shapes, so
 * series can be told apart without relying on hue (WCAG 1.4.1).
 */

/**
 * Shape drawn at each sample point of a line. `"triangle"` points up,
 * `"cross"` is a plus sign and `"x"` the same turned 45 degrees.
 */
export type DotShape =
  | "circle"
  | "square"
  | "diamond"
  | "triangle"
  | "triangle-down"
  | "triangle-left"
  | "triangle-right"
  | "cross"
  | "x"
  | "star";

/** SVG `stroke-dasharray`: the raw string, one number, or a list of numbers. */
export type DashPattern = string | number | readonly number[];

/** Format a `DashPattern` into an SVG `stroke-dasharray` string. */
export function formatDashPattern(
  dash: DashPattern | undefined,
  repeatNumber = false,
): string | undefined {
  if (dash == null) return undefined;
  if (typeof dash === "string") return dash;
  if (typeof dash === "number") {
    return repeatNumber ? `${dash} ${dash}` : String(dash);
  }
  return dash.join(" ");
}

/**
 * Resolve `dash` / `dashed` to a `stroke-dasharray`. `dash` wins; a bare
 * `dashed` falls back to the chart's own default pattern.
 */
export function lineDashArray(
  style: { dash?: DashPattern; dashed?: boolean },
  fallback: string,
): string | undefined {
  if (style.dash != null && style.dash !== "") {
    return formatDashPattern(style.dash);
  }
  return style.dashed ? fallback : undefined;
}

/** Default pattern of a `dashed` line, and of its short legend sample. */
export const LINE_DASH = "6 3";
export const LEGEND_DASH = "4 2";

const round = (value: number) => Math.round(value * 100) / 100;

/** A corner of a shape, as its offset from the shape's center. */
type Offset = readonly [number, number];

/** `offsets` turned about the center, clockwise on screen. */
function turned(offsets: readonly Offset[], radians: number): Offset[] {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return offsets.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
}

/** Quarter turns that take the upward `"triangle"` to each direction. */
const TRIANGLE_TURNS: Partial<Record<DotShape, number>> = {
  "triangle-right": 1,
  "triangle-down": 2,
  "triangle-left": 3,
};

/**
 * Corners of a polygonal shape. The factors size each one to the area
 * of a circle of radius `r`.
 */
function shapeCorners(shape: DotShape, r: number): Offset[] {
  if (shape === "diamond") {
    const half = r * 1.25;
    return [
      [0, -half],
      [half, 0],
      [0, half],
      [-half, 0],
    ];
  }
  if (shape === "cross" || shape === "x") {
    // A plus sign of five squares: `arm` is half an arm's thickness.
    const arm = r * 0.396;
    const tip = 3 * arm;
    const plus: Offset[] = [
      [-tip, -arm],
      [-arm, -arm],
      [-arm, -tip],
      [arm, -tip],
      [arm, -arm],
      [tip, -arm],
      [tip, arm],
      [arm, arm],
      [arm, tip],
      [-arm, tip],
      [-arm, arm],
      [-tip, arm],
    ];
    return shape === "x" ? turned(plus, Math.PI / 4) : plus;
  }
  if (shape === "star") {
    // Five points, starting at the top one.
    const outer = r * 1.673;
    const inner = outer * 0.382;
    const corners: Offset[] = [];
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const radius = i % 2 === 0 ? outer : inner;
      corners.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    }
    return corners;
  }
  // Equilateral triangle centered on its centroid, pointing up.
  const side = r * 2.69;
  const height = (side * Math.sqrt(3)) / 2;
  const up: Offset[] = [
    [0, (-2 * height) / 3],
    [side / 2, height / 3],
    [-side / 2, height / 3],
  ];
  const turns = TRIANGLE_TURNS[shape] ?? 0;
  return turns ? turned(up, (turns * Math.PI) / 2) : up;
}

/**
 * Path for a non-circular dot centered on (cx, cy), or undefined for a
 * circle. Each shape is sized to cover about the area of a circle of
 * radius `r`, so shapes of one radius read as the same weight.
 */
export function dotShapePath(
  shape: DotShape | undefined,
  cx: number,
  cy: number,
  r: number,
): string | undefined {
  if (!shape || shape === "circle") return undefined;
  if (shape === "square") {
    const half = round(r * 0.89);
    return `M${round(cx - half)},${round(cy - half)}h${2 * half}v${2 * half}h${-2 * half}Z`;
  }
  let d = "";
  for (const [dx, dy] of shapeCorners(shape, r)) {
    d += `${d ? "L" : "M"}${round(cx + dx)},${round(cy + dy)}`;
  }
  return `${d}Z`;
}
