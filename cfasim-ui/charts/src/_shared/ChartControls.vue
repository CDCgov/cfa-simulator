<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { ChartControlsPosition, ControlsSize } from "./chartControls.js";
import type { PlacedControls } from "./useChartPadding.js";

/**
 * A chart's `controls` slot, laid over the room its header keeps for it.
 * Zero-height and in flow directly before the svg, like the legend toggles.
 */
defineProps<{
  placed: PlacedControls | null;
  position?: ChartControlsPosition;
  /** Left and right edges of the text over the plot, in svg pixels. */
  left: number;
  right: number;
}>();

const emit = defineEmits<{
  /** The size of the slot's content, `null` once it is gone. */
  (e: "resize", size: ControlsSize | null): void;
}>();

const contentRef = ref<HTMLElement | null>(null);
let observer: ResizeObserver | null = null;

onMounted(() => {
  const content = contentRef.value!;
  const measure = () =>
    emit("resize", {
      width: content.offsetWidth,
      height: content.offsetHeight,
    });
  measure();
  observer = new ResizeObserver(measure);
  observer.observe(content);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  emit("resize", null);
});
</script>

<template>
  <div class="chart-controls">
    <div
      class="chart-controls-row"
      :class="{ 'chart-controls-row--left': position === 'left' }"
      :style="{
        top: `${placed?.top ?? 0}px`,
        left: `${left}px`,
        width: `${Math.max(0, right - left - (placed?.insetRight ?? 0))}px`,
      }"
    >
      <div
        ref="contentRef"
        class="chart-controls-content"
        role="group"
        aria-label="Chart controls"
      >
        <slot />
      </div>
      <div
        class="chart-controls-below"
        :style="{ right: `${-(placed?.insetRight ?? 0)}px` }"
      >
        <slot name="below" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.chart-controls {
  position: relative;
  height: 0;
  z-index: 1;
}

/* Spans the title too, which stays selectable under it. */
.chart-controls-row {
  position: absolute;
  display: flex;
  justify-content: flex-end;
  pointer-events: none;
}

.chart-controls-row--left {
  justify-content: flex-start;
}

.chart-controls-row > * {
  pointer-events: auto;
}

.chart-controls-content {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: inherit;
  gap: 0.5em 0.75em;
}

.chart-controls-below {
  position: absolute;
  top: 100%;
}
</style>
