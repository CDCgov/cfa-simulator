/**
 * Non-color encodings for line marks: dash patterns and dot shapes, so
 * series can be told apart without relying on hue (WCAG 1.4.1).
 */

/** Shape drawn at each sample point of a line. */
export type DotShape = "circle" | "square" | "diamond" | "triangle";

/** SVG `stroke-dasharray`: the raw string, one number, or a list of numbers. */
export type DashPattern = string | number | readonly number[];

/**
 * Resolve `dash` / `dashed` to a `stroke-dasharray`. `dash` wins; a bare
 * `dashed` falls back to the chart's own default pattern.
 */
export function lineDashArray(
  style: { dash?: DashPattern; dashed?: boolean },
  fallback: string,
): string | undefined {
  const { dash } = style;
  if (dash != null && dash !== "") {
    if (typeof dash === "string") return dash;
    if (typeof dash === "number") return String(dash);
    return dash.join(" ");
  }
  return style.dashed ? fallback : undefined;
}

/** Default pattern of a `dashed` line, and of its short legend sample. */
export const LINE_DASH = "6 3";
export const LEGEND_DASH = "4 2";

const round = (value: number) => Math.round(value * 100) / 100;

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
  if (shape === "diamond") {
    const half = round(r * 1.25);
    return `M${round(cx)},${round(cy - half)}L${round(cx + half)},${round(cy)}L${round(cx)},${round(cy + half)}L${round(cx - half)},${round(cy)}Z`;
  }
  // Equilateral triangle, pointing up, centered on its centroid.
  const side = r * 2.69;
  const height = (side * Math.sqrt(3)) / 2;
  return `M${round(cx)},${round(cy - (2 * height) / 3)}L${round(cx + side / 2)},${round(cy + height / 3)}L${round(cx - side / 2)},${round(cy + height / 3)}Z`;
}
