import { computed } from "vue";
import type { FacetChart, FacetGroup } from "../_shared/chartFacets.js";
import type { InlineLegendItem } from "../_shared/inlineLegend.js";
import {
  CARTESIAN_LEFT_PADDING,
  INLINE_LEGEND_ROW_HEIGHT,
  layoutLegend,
} from "../_shared/useChartPadding.js";

/** The items and layout of the one legend a `ChartFacets` draws. */
export function useFacetsLegend(
  group: FacetGroup,
  options: { shown: () => boolean; width: () => number },
) {
  /** Each label's item, and the first chart to have it. */
  const entries = computed(() => {
    const byLabel = new Map<
      string,
      { item: InlineLegendItem; chart: FacetChart }
    >();
    if (!options.shown()) return byLabel;
    for (const chart of group.charts) {
      for (const item of chart.legend.items()) {
        if (!byLabel.has(item.label)) byLabel.set(item.label, { item, chart });
      }
    }
    return byLabel;
  });

  // The charts come from one template, so the first speaks for their styling.
  const styledBy = computed(() => Array.from(entries.value.values())[0]?.chart);

  // Wrapped clear of the widest y axis rather than this one: expanded, the
  // panels' height follows from the legend's, and the axis from the panels'.
  const layout = computed(() =>
    layoutLegend(
      Array.from(entries.value.keys()),
      Math.max(0, options.width() - CARTESIAN_LEFT_PADDING.withYLabel),
      styledBy.value?.legend.layout(),
    ),
  );

  return {
    entries,
    styledBy,
    layout,
    atBottom: computed(() => styledBy.value?.legend.position() === "bottom"),
    /** 0 without a legend. */
    height: computed(() => layout.value.rowCount * INLINE_LEGEND_ROW_HEIGHT),
  };
}

export type FacetsLegend = ReturnType<typeof useFacetsLegend>;
