<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";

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

const emit = defineEmits<{
  /** Fired in click mode when user dismisses the tooltip */
  (e: "close"): void;
}>();

const contentRef = ref<HTMLElement | null>(null);

function onPointerDown(event: PointerEvent) {
  const target = event.target;
  if (
    target instanceof Node &&
    contentRef.value &&
    contentRef.value.contains(target)
  ) {
    return;
  }
  emit("close");
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape" && !event.defaultPrevented) emit("close");
}

function removeDismissListeners() {
  if (typeof document === "undefined") return;
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("keydown", onKeyDown, true);
}

watch(
  () => props.mode === "click" && props.open,
  (active) => {
    if (typeof document === "undefined") return;
    if (active) {
      document.addEventListener("pointerdown", onPointerDown, true);
      document.addEventListener("keydown", onKeyDown, true);
    } else {
      removeDismissListeners();
    }
  },
  { immediate: true },
);

onBeforeUnmount(removeDismissListeners);
</script>

<template>
  <div
    v-if="open"
    ref="contentRef"
    class="chart-tooltip-content"
    :style="{
      position: 'absolute',
      left: `${x + sideOffset}px`,
      top: `${y}px`,
      transform: 'translateY(-50%)',
      pointerEvents: mode === 'click' ? 'auto' : undefined,
    }"
  >
    <slot />
  </div>
</template>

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
