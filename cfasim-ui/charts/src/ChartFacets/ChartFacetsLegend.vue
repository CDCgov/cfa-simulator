<script setup lang="ts">
import { computed } from "vue";
import type { FacetGroup } from "../_shared/chartFacets.js";
import ChartInlineLegend from "../_shared/ChartInlineLegend.vue";
import ChartLegendToggles from "../_shared/ChartLegendToggles.vue";
import {
  INLINE_LEGEND_ROW_HEIGHT,
  positionLegendItems,
} from "../_shared/useChartPadding.js";
import { useLegendToggle } from "../_shared/useLegendToggle.js";
import type { FacetsLegend } from "./facetsLegend.js";

/**
 * One legend for every chart of a `ChartFacets`. Each label shows once, and
 * a click or hover on it reaches every chart.
 */
const props = defineProps<{
  group: FacetGroup;
  legend: FacetsLegend;
  /** Width of the group, in pixels. */
  width: number;
  /** Left edge of the legend, in pixels. */
  left: number;
}>();

const { entries, styledBy, layout, height } = props.legend;
const charts = computed(() => Array.from(props.group.charts));

const placedItems = computed(() =>
  positionLegendItems(
    Array.from(entries.value.values(), (entry) => entry.item),
    layout.value.positions,
    props.left,
    INLINE_LEGEND_ROW_HEIGHT / 2,
  ),
);

const toggleMode = computed(
  () =>
    charts.value.map((chart) => chart.legend.toggle()).find(Boolean) ?? false,
);
const isHighlighting = computed(() =>
  charts.value.some((chart) => chart.legend.highlight()),
);

const { isHidden, toggle, isolate } = useLegendToggle({
  hidden: () =>
    Array.from(
      new Set(charts.value.flatMap((chart) => chart.legend.hiddenLabels())),
    ),
  onUpdate: (labels) => {
    for (const chart of charts.value) chart.legend.setHidden(labels);
  },
});

function onClick(label: string) {
  entries.value.get(label)?.chart.legend.click(label);
}

function onToggle(label: string) {
  onClick(label);
  if (toggleMode.value === "isolate") {
    isolate(label, Array.from(entries.value.keys()));
  } else {
    toggle(label);
  }
}

function onHover(label: string | null) {
  for (const chart of charts.value) chart.legend.setHighlight(label);
}
</script>

<template>
  <div v-if="styledBy" class="chart-facets-legend">
    <ChartLegendToggles
      v-if="toggleMode"
      :items="placedItems"
      :is-hidden="isHidden"
      :font-size="styledBy.legend.labelStyle().fontSize"
      :font-weight="styledBy.legend.labelStyle().fontWeight"
      @toggle="onToggle"
      @hover="onHover"
    />
    <svg
      role="img"
      :aria-label="`Legend: ${Array.from(entries.keys()).join(', ')}`"
      :width="width"
      :height="height"
    >
      <ChartInlineLegend
        :items="placedItems"
        :is-hidden="isHidden"
        :hoverable="isHighlighting && !toggleMode"
        :label-style="styledBy.legend.labelStyle()"
        @hover="onHover"
        @click="onClick"
      />
    </svg>
  </div>
</template>

<style scoped>
.chart-facets-legend svg {
  display: block;
}
</style>
