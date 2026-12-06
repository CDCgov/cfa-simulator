<script setup lang="ts">
import { computed } from "vue";
import {
  MAX_EXPORT_DIMENSION,
  MIN_EXPORT_DIMENSION,
  useChartExportSize,
  type ChartExportSize,
} from "../_shared/chartExportSize.js";

const props = defineProps<{
  /** Size the chart is drawn at now, whether set here or fitted. */
  size: ChartExportSize;
}>();

const { exportSize, setExportSize } = useChartExportSize();

// The set size itself when there is one: a chart that reports its size from
// a measurement (the map) trails a change by a frame.
const shown = computed(
  () =>
    exportSize.value ?? {
      width: Math.round(props.size.width),
      height: Math.round(props.size.height),
    },
);

// Committed on change (blur or Enter), not per keystroke: a half-typed
// number would redraw the chart at sizes on the way to the one wanted.
function onChange(dimension: "width" | "height", event: Event) {
  const input = event.target as HTMLInputElement;
  const value = input.valueAsNumber;
  if (Number.isFinite(value)) {
    // The other dimension is pinned at the size it has now.
    setExportSize({ ...shown.value, [dimension]: value });
  }
  // An empty or out-of-range entry that leaves the size as it was does not
  // re-render, so put the field back by hand.
  input.value = String(shown.value[dimension]);
}
</script>

<template>
  <div class="chart-size-controls" role="group" aria-label="Chart size">
    <span aria-hidden="true">Size</span>
    <input
      class="chart-size-input"
      type="number"
      aria-label="Width in pixels"
      :value="shown.width"
      :min="MIN_EXPORT_DIMENSION"
      :max="MAX_EXPORT_DIMENSION"
      step="1"
      @change="onChange('width', $event)"
    />
    <span aria-hidden="true">×</span>
    <input
      class="chart-size-input"
      type="number"
      aria-label="Height in pixels"
      :value="shown.height"
      :min="MIN_EXPORT_DIMENSION"
      :max="MAX_EXPORT_DIMENSION"
      step="1"
      @change="onChange('height', $event)"
    />
    <span aria-hidden="true">px</span>
    <button
      type="button"
      class="chart-size-fit"
      aria-label="Fit window"
      title="Fit window"
      :disabled="!exportSize"
      @click="setExportSize(null)"
    >
      <!-- The reset arrow of ChartZoomControls. -->
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M1.75 7a5.25 5.25 0 1 0 5.25-5.25c-1.48 0-2.9.6-3.94 1.6L1.75 4.7"
        />
        <path d="M1.75 1.75v2.95h2.95" />
      </svg>
    </button>
  </div>
</template>

<!-- Unscoped: the class names are specific to this component. -->
<style>
.chart-size-controls {
  display: flex;
  align-items: center;
  gap: 0.375em;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm, 0.875em);
}

.chart-size-input,
.chart-size-fit {
  box-sizing: border-box;
  height: 28px;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 0.375em;
  background: var(--color-bg-0, #fff);
  color: inherit;
  font: inherit;
}

.chart-size-input {
  /* Room for four digits and the spinner. */
  width: 5.5em;
  padding: 0 0.25em 0 0.5em;
  color: var(--color-text, inherit);
}

.chart-size-fit {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  padding: 0;
  cursor: pointer;
}

.chart-size-fit:hover:not(:disabled) {
  background: var(--color-bg-1, rgba(0, 0, 0, 0.05));
}

.chart-size-fit:disabled {
  opacity: 0.5;
  cursor: default;
}

.chart-size-input:focus-visible,
.chart-size-fit:focus-visible {
  outline: 2px solid var(--color-primary, #0057b7);
  outline-offset: 1px;
}
</style>
