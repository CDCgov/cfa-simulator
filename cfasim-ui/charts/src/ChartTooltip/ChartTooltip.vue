<script setup lang="ts">
import {
  PopoverRoot,
  PopoverAnchor,
  PopoverPortal,
  PopoverContent,
} from "reka-ui";
import { useChartFloatTarget } from "../_shared/useChartFullscreen.js";

const props = withDefaults(
  defineProps<{
    /** Pixel x-coordinate relative to the positioned parent container */
    x: number;
    /** Pixel y-coordinate relative to the positioned parent container */
    y: number;
    /** Whether the tooltip is visible */
    open: boolean;
    /** Interaction mode. Default: 'hover' */
    mode?: "hover" | "click";
    /** Offset from anchor in pixels. Default: 8 */
    sideOffset?: number;
  }>(),
  {
    mode: "hover",
    sideOffset: 16,
  },
);

// The expanded chart's dialog while there is one: a popover portaled to
// <body> would be inert and painted under it.
const floatTarget = useChartFloatTarget();

defineEmits<{
  /** Fired in click mode when user dismisses the tooltip */
  (e: "close"): void;
}>();
</script>

<template>
  <!-- Hover mode: lightweight CSS-positioned div -->
  <div
    v-if="mode === 'hover' && open"
    class="chart-tooltip-content"
    :style="{
      position: 'absolute',
      left: `${x + sideOffset}px`,
      top: `${y}px`,
      transform: 'translateY(-50%)',
    }"
  >
    <slot />
  </div>

  <!-- Click mode: reka-ui Popover for dismiss-on-outside-click -->
  <template v-else-if="mode === 'click'">
    <PopoverRoot :open="open">
      <PopoverAnchor as-child>
        <div
          class="chart-tooltip-anchor"
          :style="{ left: `${x}px`, top: `${y}px` }"
        />
      </PopoverAnchor>
      <PopoverPortal :to="floatTarget">
        <PopoverContent
          v-if="open"
          class="chart-tooltip-content"
          side="right"
          :side-offset="sideOffset"
          update-position-strategy="always"
          @pointer-down-outside="$emit('close')"
          @escape-key-down="$emit('close')"
        >
          <slot />
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </template>
</template>

<style scoped>
.chart-tooltip-anchor {
  position: absolute;
  width: 1px;
  height: 1px;
  pointer-events: none;
}
</style>

<style>
.chart-tooltip-content {
  z-index: 100;
  background: var(--color-bg-0, #fff);
  /* Set with the background, so an unthemed host page's own text color
     (white on a dark band, say) cannot land on the white fallback. */
  color: var(--color-text, #212529);
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 0.375em;
  padding: 0.5em 0.75em;
  font-size: var(--font-size-sm, 0.875rem);
  box-shadow:
    0 4px 6px -1px rgba(0, 0, 0, 0.1),
    0 2px 4px -2px rgba(0, 0, 0, 0.1);
  pointer-events: none;
}

/* Portaled into an expanded chart's dialog, it goes above the chart. */
.chart-fullscreen-dialog .chart-tooltip-content {
  z-index: calc(var(--cfasim-z-fullscreen, 1000) + 1);
}
</style>
