<script setup lang="ts">
import { computed, onUpdated, provide, shallowRef, watch } from "vue";
import { floatTargetKey } from "@cfasim-ui/shared";
import { useChartFloatTarget } from "./useChartFullscreen.js";

const props = defineProps<{
  /** Whether the chart is expanded. */
  open: boolean;
  /** Where to teleport the dialog; beside the chart when unset. */
  target?: string | HTMLElement;
  /** Names the dialog for assistive technology. */
  label?: string;
}>();

const emit = defineEmits<{
  /** The dialog's own `cancel` (Escape, a back gesture). */
  (e: "cancel", event: Event): void;
  /** The dialog closed without being asked to. */
  (e: "close"): void;
}>();

// The dialog exists only while the chart is expanded, so a collapsed chart
// adds no sibling beside itself for the page's structural selectors to meet.
const dialogRef = shallowRef<HTMLDialogElement | null>(null);
// Rendering the dialog comes first, moving the chart into it second.
const moved = computed(() => props.open && dialogRef.value !== null);

// The host can sit in the dialog of an expanded ChartFacets.
const outerTarget = useChartFloatTarget();
provide(
  floatTargetKey,
  computed(() => (moved.value && dialogRef.value) || outerTarget.value),
);

function focusIfPresent(el: Element | null): boolean {
  if (!(el instanceof HTMLElement) || !el.isConnected) return false;
  if (el === document.body) return false;
  el.focus();
  return document.activeElement === el;
}

// Moving the chart in or out of the dialog blurs whatever is focused in it,
// so focus is noted before the move and put back after.
let focusedBeforeMove: Element | null = null;
let opener: Element | null = null;
let content: Element | null = null;

watch(
  () => props.open,
  () => (focusedBeforeMove = document.activeElement),
  { flush: "pre" },
);

// The chart moves in on the render after the dialog's, so the dialog is
// shown from whichever update finds the chart inside it.
let shown: HTMLDialogElement | null = null;
onUpdated(() => {
  const dialog = dialogRef.value;
  if (!dialog || dialog === shown || !dialog.firstElementChild) return;
  shown = dialog;
  opener = focusedBeforeMove;
  content = dialog.firstElementChild;
  // Absent in very old browsers, where the wrapper's fixed box still covers
  // the window.
  if (dialog.showModal) {
    dialog.showModal();
    // The top layer covers the page, so in the dialog the chart only needs
    // to be under the menus and popovers that open over it.
    dialog.style.setProperty("--cfasim-z-fullscreen", "0");
  }
  // The menu trigger that expanded the chart moves in with it; otherwise
  // the dialog's own choice (its first control) stands.
  if (dialog.contains(focusedBeforeMove)) focusIfPresent(focusedBeforeMove);
});

watch(
  () => props.open,
  (open) => {
    if (open) return;
    // Back to where focus was, or to what expanded the chart, or to the
    // chart's menu when neither survived the collapse (the close button).
    if (focusIfPresent(focusedBeforeMove)) return;
    if (focusIfPresent(opener)) return;
    focusIfPresent(content?.querySelector(".chart-menu-button") ?? null);
  },
  { flush: "post" },
);

// A browser can close the dialog itself (a `cancel` it would not let be
// prevented); the chart's state then follows.
function onClose() {
  if (props.open && !dialogRef.value?.open) emit("close");
}
</script>

<template>
  <!-- Styled inline, so the dialog is an invisible full-window box even
  where the package CSS was never imported: the chart's wrapper paints the
  surface. `closedby="none"` leaves Escape to the chart, which may spend it
  on a tooltip or the menu first; `cancel` still arrives where the attribute
  is not supported. -->
  <Teleport v-if="open" :to="target" :disabled="!target">
    <dialog
      ref="dialogRef"
      class="chart-fullscreen-dialog"
      style="
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        overflow: visible;
      "
      closedby="none"
      :aria-label="label ?? 'Expanded chart'"
      @cancel="emit('cancel', $event)"
      @close="onClose"
    />
  </Teleport>
  <Teleport :to="dialogRef" :disabled="!moved">
    <slot />
  </Teleport>
</template>
