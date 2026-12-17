<script setup lang="ts">
import { provideFacetPanel, type FacetGroup } from "../_shared/chartFacets.js";

/** One cell of a `ChartFacets`: tells the chart inside where it sits. */
const props = defineProps<{
  group: FacetGroup;
  showsYAxis: boolean;
}>();

provideFacetPanel({
  group: props.group,
  showsYAxis: () => props.showsYAxis,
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
</style>
