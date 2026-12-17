import { computed, ref, useSlots, type ComputedRef, type Ref } from "vue";
import { isTouchDevice } from "./touch.js";
import type { PlacedControls } from "./useChartPadding.js";

/** Side of the chart its `controls` slot sits on. */
export type ChartControlsPosition = "left" | "right";

export interface ControlsSize {
  width: number;
  height: number;
}

/** The controls a chart's header makes room for. */
export interface HeaderControls extends ControlsSize {
  position: ChartControlsPosition;
  /** Width the menu takes from the svg's top right corner. */
  menuWidth: number;
}

/** Room for a row of compact controls until the real one is measured. */
const ESTIMATED_SIZE: ControlsSize = { width: 120, height: 28 };

/** Width of the corner the menu's trigger takes. */
export const MENU_CORNER_WIDTH = 44;
/** Width of the toolbar over an expanded chart that has no padding (touch). */
const TOUCH_TOOLBAR_WIDTH = 96;

/** Width the menu takes from a chart's top right corner. */
export function menuCornerWidth(
  hasMenu: boolean,
  isFullscreen: boolean,
): number {
  if (isFullscreen) return isTouchDevice() ? TOUCH_TOOLBAR_WIDTH : 0;
  return hasMenu ? MENU_CORNER_WIDTH : 0;
}

/** Backs a chart's `controls` slot: its measured size, and where it goes. */
export function useChartControls(options: {
  position: () => ChartControlsPosition | undefined;
  hasMenu: () => boolean;
  isFullscreen: () => boolean;
  /** Images have no controls, so while one is saved they take no room. */
  exporting: () => boolean;
}): {
  size: Ref<ControlsSize | null>;
  controls: ComputedRef<HeaderControls | null>;
} {
  const size = ref<ControlsSize | null>(
    useSlots().controls ? ESTIMATED_SIZE : null,
  );

  const controls = computed(() => {
    if (!size.value?.height || options.exporting()) return null;
    return {
      ...size.value,
      position: options.position() ?? "right",
      menuWidth: menuCornerWidth(options.hasMenu(), options.isFullscreen()),
    };
  });
  return { size, controls };
}

/** Half the height of the menu's trigger. */
const MENU_HALF_HEIGHT = 14;

/** Centers the menu's trigger on controls beside it. */
export function menuStyle(
  placed: Pick<PlacedControls, "menuCenter"> | null,
  isFullscreen: boolean,
): { top: string } | undefined {
  if (isFullscreen || placed?.menuCenter === undefined) return undefined;
  return { top: `${placed.menuCenter - MENU_HALF_HEIGHT}px` };
}
