import { computed } from "vue";
import type { FacetGroup, PanelChart } from "../_shared/chartFacets.js";
import type { InlineLegendItem } from "../_shared/inlineLegend.js";
import {
  INLINE_LEGEND_ROW_HEIGHT,
  layoutLegend,
} from "../_shared/useChartPadding.js";

/** The items and layout of the one legend a `ChartFacets` draws. */
export function useFacetsLegend(
  group: FacetGroup,
  options: {
    shown: () => boolean;
    /** Width the items wrap to. */
    width: () => number;
  },
) {
  /** Each label's item, and the first chart to have it. */
  const entries = computed(() => {
    const byLabel = new Map<
      string,
      { item: InlineLegendItem; chart: PanelChart }
    >();
    if (!options.shown()) return byLabel;
    for (const chart of group.charts.value) {
      for (const item of chart.legend.items()) {
        if (!byLabel.has(item.label)) byLabel.set(item.label, { item, chart });
      }
    }
    return byLabel;
  });

  // The charts come from one template, so the first speaks for their styling.
  const styledBy = computed(() => Array.from(entries.value.values())[0]?.chart);

  const layout = computed(() =>
    layoutLegend(
      Array.from(entries.value.keys()),
      Math.max(0, options.width()),
      styledBy.value?.props.legendLayout,
    ),
  );

  return {
    entries,
    styledBy,
    layout,
    atBottom: computed(() => styledBy.value?.props.legendPosition === "bottom"),
    /** 0 without a legend. */
    height: computed(() => layout.value.rowCount * INLINE_LEGEND_ROW_HEIGHT),
  };
}

export type FacetsLegend = ReturnType<typeof useFacetsLegend>;
