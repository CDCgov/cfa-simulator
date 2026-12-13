// Hatch line geometry shared by the canvas renderer and the legend swatch.

export const HATCH_DEFAULTS = { spacing: 6, width: 1.5, angle: 45 } as const;

/**
 * Line colors for a hatch with no `color`, picked by the fill under it.
 * Opaque enough to keep 3:1 contrast (WCAG 1.4.11) against common fills.
 */
export const HATCH_ON_DARK = "rgba(255,255,255,0.65)";
export const HATCH_ON_LIGHT = "rgba(0,0,0,0.65)";
/** Fill luminance above which the dark lines contrast more than the light. */
export const HATCH_LUMINANCE_SPLIT = 0.179;

export interface HatchRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * SVG path data for parallel lines covering `rect`, `spacing` apart and at
 * `angle` degrees counterclockwise from horizontal. The lines sit on a
 * lattice through the origin, so calls over different rects line up.
 */
export function hatchPath(
  rect: HatchRect,
  spacing: number,
  angle: number,
): string {
  if (!(spacing > 0)) return "";
  const radians = (angle * Math.PI) / 180;
  // y points down, so a positive angle rises to the right.
  const alongX = Math.cos(radians);
  const alongY = -Math.sin(radians);
  const acrossX = Math.sin(radians);
  const acrossY = Math.cos(radians);

  let alongMin = Infinity;
  let alongMax = -Infinity;
  let acrossMin = Infinity;
  let acrossMax = -Infinity;
  for (const x of [rect.x0, rect.x1]) {
    for (const y of [rect.y0, rect.y1]) {
      const along = x * alongX + y * alongY;
      const across = x * acrossX + y * acrossY;
      alongMin = Math.min(alongMin, along);
      alongMax = Math.max(alongMax, along);
      acrossMin = Math.min(acrossMin, across);
      acrossMax = Math.max(acrossMax, across);
    }
  }
  if (!Number.isFinite(alongMin + alongMax + acrossMin + acrossMax)) return "";

  const round = (value: number) => Math.round(value * 100) / 100;
  let d = "";
  const first = Math.ceil(acrossMin / spacing);
  const last = Math.floor(acrossMax / spacing);
  for (let line = first; line <= last; line++) {
    const originX = acrossX * line * spacing;
    const originY = acrossY * line * spacing;
    d +=
      `M${round(originX + alongX * alongMin)},${round(originY + alongY * alongMin)}` +
      `L${round(originX + alongX * alongMax)},${round(originY + alongY * alongMax)}`;
  }
  return d;
}
