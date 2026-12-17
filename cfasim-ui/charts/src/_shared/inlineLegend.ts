import type { ColorScaleLegendLayout } from "./colorScaleLegend.js";
import type { DotShape } from "./lineMark.js";

/** One item of the legend strip drawn by `ChartInlineLegend`. */
export interface InlineLegendItem {
  label: string;
  color: string;
  type: "series" | "bar" | "area" | "section" | "scale";
  /** Resolved `stroke-dasharray` of the legend's line sample. */
  dash?: string;
  /** A bar's swatch is outlined only when this is set, for a box. */
  fillOpacity?: number;
  /** Series only: false for a dots-only series. */
  line?: boolean;
  /** Series only: colored per point, so `color` is the scale's ramp. */
  ramp?: boolean;
  dot?: {
    r: number;
    fill: string;
    opacity?: number;
    stroke?: string;
    shape?: DotShape;
  };
  /** Color-scale legend: title, min, ramp and max laid out in a row. */
  scale?: ColorScaleLegendLayout;
}

/** An item placed by `positionLegendItems`. */
export type PlacedLegendItem = InlineLegendItem & {
  x: number;
  y: number;
  width: number;
};

/** Whether an item stands for a toggleable, highlightable mark. */
export function isMarkItem(item: InlineLegendItem): boolean {
  return item.type !== "section" && item.type !== "scale";
}

/**
 * Whether an item means the same in every facet, so one legend can show it
 * for them all. Sections and color scales belong to one panel's data.
 */
export function isFacetLegendItem(item: InlineLegendItem): boolean {
  return isMarkItem(item) && !item.ramp;
}
