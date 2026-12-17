<script setup lang="ts">
import { computed } from "vue";
import type { FacetChart, FacetGroup } from "../_shared/chartFacets.js";
import ChartInlineLegend from "../_shared/ChartInlineLegend.vue";
import ChartLegendToggles from "../_shared/ChartLegendToggles.vue";
import type { InlineLegendItem } from "../_shared/inlineLegend.js";
import {
  INLINE_LEGEND_ROW_HEIGHT,
  layoutLegend,
  positionLegendItems,
} from "../_shared/useChartPadding.js";
import { useLegendToggle } from "../_shared/useLegendToggle.js";

/**
 * One legend for every chart of a `ChartFacets`. Each label shows once, and
 * a click or hover on it reaches every chart.
 */
const props = defineProps<{
  group: FacetGroup;
  /** Width of the group, in pixels. */
  width: number;
}>();

const charts = computed(() => Array.from(props.group.charts));

/** Each label's item, and the first chart to have it. */
const entries = computed(() => {
  const byLabel = new Map<
    string,
    { item: InlineLegendItem; chart: FacetChart }
  >();
  for (const chart of charts.value) {
    for (const item of chart.legend.items()) {
      if (!byLabel.has(item.label)) byLabel.set(item.label, { item, chart });
    }
  }
  return byLabel;
});

// The charts come from one template, so the first speaks for their styling.
const first = computed(() => Array.from(entries.value.values())[0]?.chart);
const left = computed(() => charts.value[0]?.headerLeft() ?? 0);

const layout = computed(() =>
  layoutLegend(
    Array.from(entries.value.keys()),
    Math.max(0, props.width - left.value),
    first.value?.legend.layout(),
  ),
);

const placedItems = computed(() =>
  positionLegendItems(
    Array.from(entries.value.values(), (entry) => entry.item),
    layout.value.positions,
    left.value,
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
  <div v-if="first && width > 0" class="chart-facets-legend">
    <ChartLegendToggles
      v-if="toggleMode"
      :items="placedItems"
      :is-hidden="isHidden"
      :font-size="first.legend.labelStyle().fontSize"
      :font-weight="first.legend.labelStyle().fontWeight"
      @toggle="onToggle"
      @hover="onHover"
    />
    <svg
      role="img"
      :aria-label="`Legend: ${Array.from(entries.keys()).join(', ')}`"
      :width="width"
      :height="layout.rowCount * INLINE_LEGEND_ROW_HEIGHT"
    >
      <ChartInlineLegend
        :items="placedItems"
        :is-hidden="isHidden"
        :hoverable="isHighlighting && !toggleMode"
        :label-style="first.legend.labelStyle()"
        @hover="onHover"
        @click="onClick"
      />
    </svg>
  </div>
</template>

<style scoped>
.chart-facets-legend {
  grid-column: 1 / -1;
}

.chart-facets-legend svg {
  display: block;
}
</style>
