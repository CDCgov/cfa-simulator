<script setup lang="ts">
import { provideFacetPanel, type FacetGroup } from "../_shared/chartFacets.js";

/** One cell of a `ChartFacets`: tells the chart inside where it sits. */
const props = defineProps<{
  group: FacetGroup;
  index: number;
  showsYAxis: boolean;
  isUnderMenu: boolean;
}>();

provideFacetPanel({
  group: props.group,
  index: () => props.index,
  showsYAxis: () => props.showsYAxis,
  isUnderMenu: () => props.isUnderMenu,
});
</script>

<template>
  <div class="chart-facet">
    <slot />
  </div>
</template>

<style scoped>
.chart-facet {
  min-width: 0;
}

/* Inline, an svg leaves a gap under it that an expanded group has no room for. */
.chart-facet :deep(.chart-wrapper > svg) {
  display: block;
}
</style>
