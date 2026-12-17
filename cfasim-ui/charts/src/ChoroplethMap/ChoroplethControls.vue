<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  menuCornerWidth,
  type ChartControlsPosition,
} from "../_shared/chartControls.js";

/**
 * The map's `controls` slot, in flow between the header and the map. At the
 * right it moves up to the title's line when the centered header leaves room.
 */
const props = defineProps<{
  position?: ChartControlsPosition;
  header: HTMLElement | null;
  titleLineHeight: number;
  hasMenu: boolean;
  hasZoomControls: boolean;
  isFullscreen: boolean;
}>();

const emit = defineEmits<{
  /** Center of the controls when they share a line with the menu. */
  (e: "menuCenter", center: number | undefined): void;
}>();

/** Space between the header and controls beside it. */
const HEADER_GAP = 16;
/** Top padding of the header. */
const HEADER_PADDING = 8;
/** Width of the corner the zoom buttons take. */
const ZOOM_CORNER_WIDTH = 44;

const rowRef = ref<HTMLElement | null>(null);
const contentRef = ref<HTMLElement | null>(null);
const sizes = ref({
  width: 0,
  headerWidth: 0,
  headerHeight: 0,
  contentWidth: 0,
  contentHeight: 0,
});
let observer: ResizeObserver | null = null;

function measure() {
  sizes.value = {
    width: rowRef.value?.offsetWidth ?? 0,
    headerWidth: props.header?.offsetWidth ?? 0,
    headerHeight: props.header?.offsetHeight ?? 0,
    contentWidth: contentRef.value?.offsetWidth ?? 0,
    contentHeight: contentRef.value?.offsetHeight ?? 0,
  };
}

function observe() {
  observer?.disconnect();
  for (const element of [rowRef.value, contentRef.value, props.header]) {
    if (element) observer?.observe(element);
  }
  measure();
}

onMounted(() => {
  observer = new ResizeObserver(measure);
  observe();
});
watch(() => props.header, observe, { flush: "post" });
onBeforeUnmount(() => {
  observer?.disconnect();
  emit("menuCenter", undefined);
});

const isRight = computed(() => props.position !== "left");
const menuWidth = computed(() =>
  menuCornerWidth(props.hasMenu, props.isFullscreen),
);
const isBeside = computed(() => {
  const { width, headerWidth, contentWidth } = sizes.value;
  if (!isRight.value || headerWidth === 0) return false;
  const room = (width - headerWidth) / 2 - menuWidth.value - HEADER_GAP;
  return contentWidth <= room;
});
/** With no header, a row at the right starts beside the menu. */
const isBesideMenu = computed(
  () => isRight.value && (isBeside.value || sizes.value.headerHeight === 0),
);

const rowStyle = computed(() => ({
  paddingRight: isBesideMenu.value ? `${menuWidth.value}px` : undefined,
  paddingLeft:
    !isRight.value && props.hasZoomControls
      ? `${ZOOM_CORNER_WIDTH}px`
      : undefined,
}));

const lineCenter = computed(() => HEADER_PADDING + props.titleLineHeight / 2);
const contentStyle = computed(() => {
  if (!isBeside.value) return undefined;
  const { headerHeight, contentHeight } = sizes.value;
  const top = lineCenter.value - contentHeight / 2 - headerHeight;
  return { top: `${top}px` };
});

watch(
  () => {
    if (!isBesideMenu.value || menuWidth.value === 0) return undefined;
    return isBeside.value ? lineCenter.value : sizes.value.contentHeight / 2;
  },
  (center) => emit("menuCenter", center),
);
</script>

<template>
  <div
    ref="rowRef"
    class="choropleth-controls"
    :class="{ 'is-left': !isRight, 'is-beside': isBeside }"
    :style="rowStyle"
  >
    <div
      ref="contentRef"
      class="choropleth-controls-content"
      role="group"
      aria-label="Map controls"
      :style="contentStyle"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
.choropleth-controls {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: flex-end;
  box-sizing: border-box;
  width: 100%;
  margin-bottom: 8px;
  pointer-events: none;
}

.choropleth-controls.is-left {
  justify-content: flex-start;
}

.choropleth-controls.is-beside {
  height: 0;
  margin: 0;
}

.choropleth-controls-content {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-self: flex-start;
  justify-content: inherit;
  gap: 0.5em 0.75em;
  pointer-events: auto;
}
</style>
