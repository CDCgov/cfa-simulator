<script setup lang="ts" generic="Facet">
import { computed } from "vue";
import {
  createFacetGroup,
  FACET_LEFT_PADDING,
} from "../_shared/chartFacets.js";
import { useChartSize } from "../_shared/useChartSize.js";
import ChartFacetPanel from "./ChartFacetPanel.vue";
import ChartFacetsLegend from "./ChartFacetsLegend.vue";

export interface ChartFacetsProps<Facet> {
  /** One entry per panel, passed to the default slot as `facet`. */
  facets: readonly Facet[];
  /**
   * Panels per row. When omitted, as many as fit at `minPanelWidth`, up to
   * one row of them all.
   */
  columns?: number;
  /**
   * Narrowest a panel gets before the panels wrap to another row, in
   * pixels, not counting the y axis. Ignored when `columns` is set.
   */
  minPanelWidth?: number;
  /** Draw every panel on one x range, and zoom them together. */
  sharedX?: boolean;
  /**
   * Draw every panel on one y range, with the y axis labeled on the first
   * panel of each row only. When false, every panel labels its y axis.
   */
  sharedY?: boolean;
  /**
   * Draw one legend for the group in place of one in every panel. Marks
   * with the same legend label share an item, and toggling or highlighting
   * it applies to every panel.
   */
  sharedLegend?: boolean;
  /** Accessible name of the group of charts. */
  ariaLabel?: string;
}

const props = withDefaults(defineProps<ChartFacetsProps<Facet>>(), {
  minPanelWidth: 160,
  sharedX: true,
  sharedY: true,
  sharedLegend: true,
});

defineSlots<{
  /** The chart for one facet. */
  default(props: { facet: Facet; index: number }): unknown;
}>();

const group = createFacetGroup({
  sharedX: () => props.sharedX,
  sharedY: () => props.sharedY,
  sharedLegend: () => props.sharedLegend,
});

const legendAtBottom = computed(() => {
  for (const chart of group.charts) {
    return chart.legend.position() === "bottom";
  }
  return false;
});

const { containerRef, widthProbeRef, measuredWidth } = useChartSize();

/** Extra width of a panel that draws the y axis over one that does not. */
const yAxisExtra = computed(() =>
  Math.max(0, group.yAxisWidth.value - FACET_LEFT_PADDING),
);

const columnCount = computed(() => {
  if (props.columns !== undefined) {
    return Math.max(1, Math.floor(props.columns) || 1);
  }
  const count = Math.max(1, props.facets.length);
  // Not measured yet (server render, first pass): one row.
  if (measuredWidth.value === 0) return count;
  const fit = props.sharedY
    ? (measuredWidth.value - yAxisExtra.value) / props.minPanelWidth
    : measuredWidth.value / (props.minPanelWidth + yAxisExtra.value);
  return Math.min(count, Math.max(1, Math.floor(fit)));
});

// The first column is wider by the y axis, so every plot is equally wide.
const gridTemplateColumns = computed(() => {
  const count = columnCount.value;
  if (!props.sharedY || count === 1) return `repeat(${count}, minmax(0, 1fr))`;
  const extra = yAxisExtra.value;
  return `calc(${extra}px + (100% - ${extra}px) / ${count}) repeat(${count - 1}, minmax(0, 1fr))`;
});
</script>

<template>
  <div
    ref="containerRef"
    class="chart-facets"
    :role="ariaLabel ? 'group' : undefined"
    :aria-label="ariaLabel"
    :style="{ gridTemplateColumns }"
  >
    <div ref="widthProbeRef" class="chart-facets-probe" />
    <ChartFacetsLegend
      v-if="sharedLegend && !legendAtBottom"
      :group="group"
      :width="measuredWidth"
    />
    <ChartFacetPanel
      v-for="(facet, index) in facets"
      :key="index"
      :group="group"
      :shows-y-axis="!sharedY || index % columnCount === 0"
    >
      <slot :facet="facet" :index="index" />
    </ChartFacetPanel>
    <ChartFacetsLegend
      v-if="sharedLegend && legendAtBottom"
      :group="group"
      :width="measuredWidth"
    />
  </div>
</template>

<style scoped>
.chart-facets {
  display: grid;
  position: relative;
  width: 100%;
  row-gap: 1em;
}

/* Out of the grid's flow before the script pins it, too. */
.chart-facets-probe {
  position: absolute;
}
</style>
