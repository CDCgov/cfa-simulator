import { computed, onMounted, onUnmounted, ref } from "vue";
import type { ChartMenuItem } from "../ChartMenu/ChartMenu.vue";
import { useChartExportSize } from "./chartExportSize.js";
import { isTouchDevice } from "./touch.js";

/** Padding around the expanded chart on desktop, in px. */
const FRAME_PADDING = 32;
/** Top padding on desktop: clears the toolbar (size, export menu, close). */
const TOOLBAR_CLEARANCE = 56;

/**
 * Module-level refcount so multiple expanded charts on the same page
 * share one body-scroll lock — the last one to collapse restores the
 * original `overflow` value.
 */
let bodyLockCount = 0;
let savedBodyOverflow = "";

function lockBodyScroll() {
  if (typeof document === "undefined") return;
  if (bodyLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  bodyLockCount++;
}

function unlockBodyScroll() {
  if (typeof document === "undefined") return;
  if (bodyLockCount === 0) return;
  bodyLockCount--;
  if (bodyLockCount === 0) {
    document.body.style.overflow = savedBodyOverflow;
  }
}

/**
 * Pinch-zoom lock (touch devices): a `position: fixed` overlay covers the
 * *layout* viewport, so if the user has pinch-zoomed the page, the
 * expanded chart's corners (controls, ✕) sit outside the visible area.
 * Tightening the viewport meta to `maximum-scale=1` snaps the page zoom
 * back to 1× and holds it while expanded — a pinch should zoom the chart,
 * not the page. The last chart to collapse restores the original content
 * so page zoom (an accessibility feature) comes back. No-op without a
 * viewport meta or on mouse-only devices.
 */
let viewportLockCount = 0;
let savedViewportContent: string | null = null;

function viewportMeta(): HTMLMetaElement | null {
  return document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
}

function lockViewportZoom() {
  if (typeof document === "undefined" || !isTouchDevice()) return;
  const meta = viewportMeta();
  if (!meta) return;
  if (viewportLockCount === 0) {
    savedViewportContent = meta.getAttribute("content");
    // Append rather than replace so app directives (e.g. viewport-fit for
    // safe-area insets) survive while expanded; a later duplicate key wins.
    const base = savedViewportContent || "width=device-width, initial-scale=1";
    meta.setAttribute("content", `${base}, maximum-scale=1`);
  }
  viewportLockCount++;
}

function unlockViewportZoom() {
  if (typeof document === "undefined") return;
  if (viewportLockCount === 0) return;
  viewportLockCount--;
  if (viewportLockCount === 0) {
    const meta = viewportMeta();
    if (meta && savedViewportContent != null) {
      meta.setAttribute("content", savedViewportContent);
    }
    savedViewportContent = null;
  }
}

export interface ChartFullscreenOptions {
  /**
   * Reactive getter for where to teleport the expanded chart. A CSS
   * selector or element; resolves to `"body"` when unset. Teleporting
   * out to the document root is what makes `position: fixed` reliable:
   * a `transform`/`filter`/`contain`/`perspective` on any ancestor would
   * otherwise become the containing block and trap the "fullscreen" box
   * inside it.
   */
  target?: () => string | HTMLElement | undefined;
  /**
   * Escape presses to leave alone, such as the one that just closed this
   * chart's tooltip, so the chart stays expanded on that press.
   */
  skipEscape?: (event: KeyboardEvent) => boolean;
  /**
   * Whether the expanded chart shows the toolbar's size fields. Without
   * them it fills the window, since a remembered size could not be changed.
   * Defaults to true.
   */
  sizable?: () => boolean;
}

/**
 * Tracks whether the chart is in "expanded" mode (fills the window). The
 * browser Fullscreen API isn't used — avoiding its restrictions
 * (user-gesture requirement, permission policy, iframe sandboxing) and
 * keeping the chart inside the document so the rest of the page stays
 * keyboard-navigable.
 *
 * Resilience is the whole point here, so the layout is driven two ways
 * that don't depend on the CSS cascade:
 *  - `fullscreenStyle` returns the critical layout as an *inline* style
 *    object. Inline styles outrank any class rule regardless of stylesheet
 *    source order, so they beat each chart's scoped `position: relative`
 *    base rule (equal specificity, and the scoped rule often loads last)
 *    and still work even if the consumer never imported the package CSS.
 *  - `teleportTarget` moves the node to the document root so the fixed
 *    positioning resolves against the viewport, not a transformed ancestor.
 * The `.is-fullscreen` class remains on the wrapper only as a hook for the
 * one rule inline styles can't express (ChoroplethMap's SVG stretch).
 */
export function useChartFullscreen(opts: ChartFullscreenOptions = {}) {
  const isFullscreen = ref(false);
  let locked = false;

  // Visual-viewport pinning. A fixed overlay covers the *layout* viewport,
  // but on a pinch-zoomed page only part of that is visible — and iOS
  // refuses to programmatically reset page zoom (the viewport-meta clamp
  // above is best-effort; it works on Android and older iOS). While
  // expanded, track the visual viewport and pin the overlay to exactly the
  // visible box instead of `inset: 0`, so the chart and its controls are
  // always fully on screen whatever the page zoom.
  const visualBox = ref<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  function updateVisualBox() {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    // Always box off the visual viewport while it's observable — at 1×
    // this equals inset: 0, and it additionally tracks mobile URL-bar
    // collapse. `inset: 0` remains only as the no-API fallback.
    visualBox.value = {
      top: vv.offsetTop,
      left: vv.offsetLeft,
      width: vv.width,
      height: vv.height,
    };
  }

  function watchVisualViewport(on: boolean) {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    if (on) {
      vv.addEventListener("resize", updateVisualBox);
      vv.addEventListener("scroll", updateVisualBox);
      updateVisualBox();
    } else {
      vv.removeEventListener("resize", updateVisualBox);
      vv.removeEventListener("scroll", updateVisualBox);
      visualBox.value = null;
    }
  }

  function setExpanded(value: boolean) {
    if (value === isFullscreen.value) return;
    isFullscreen.value = value;
    if (value && !locked) {
      lockBodyScroll();
      lockViewportZoom();
      watchVisualViewport(true);
      locked = true;
    } else if (!value && locked) {
      unlockBodyScroll();
      unlockViewportZoom();
      watchVisualViewport(false);
      locked = false;
    }
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== "Escape" || !isFullscreen.value) return;
    if (opts.skipEscape?.(e)) return;
    // Skip when Esc is closing a menu/dialog layered on top of us so we
    // don't collapse the chart at the same time. Reka's dropdown menu
    // uses a document-level Esc listener and doesn't call preventDefault,
    // so checking the event target is the most reliable signal.
    const t = e.target;
    if (t instanceof Element && t.closest('[role="menu"], [role="dialog"]')) {
      return;
    }
    setExpanded(false);
  }

  function enter() {
    setExpanded(true);
  }
  function exit() {
    setExpanded(false);
  }
  function toggle() {
    setExpanded(!isFullscreen.value);
  }

  onMounted(() => {
    if (typeof document === "undefined") return;
    document.addEventListener("keydown", onKey);
  });
  onUnmounted(() => {
    if (typeof document === "undefined") return;
    document.removeEventListener("keydown", onKey);
    // Component torn down while expanded — release the locks so the body
    // doesn't stay frozen and page zoom comes back.
    if (locked) {
      unlockBodyScroll();
      unlockViewportZoom();
      watchVisualViewport(false);
      locked = false;
    }
  });

  /**
   * The menu item that expands the chart, shared by useChartMenu and any
   * chart (e.g. ChoroplethMap) that builds its menu list directly. Charts
   * leave it out while expanded, where the toolbar's close button is the
   * way back.
   */
  const menuItem = computed<ChartMenuItem>(() => ({
    label: "Fullscreen",
    icon: "expand",
    action: toggle,
  }));

  const { exportSize: sharedExportSize } = useChartExportSize();

  /**
   * The size the expanded chart draws at, or `null` to fill the window.
   * Touch devices always fill: the size controls are a desktop export aid.
   */
  const exportSize = computed(() =>
    isFullscreen.value && !isTouchDevice() && (opts.sizable?.() ?? true)
      ? sharedExportSize.value
      : null,
  );

  /**
   * Wrapper padding while expanded. With an export size the padding centers
   * a content box of exactly that size, so in-flow children keep sharing the
   * svg's origin; a size too big for the window keeps the base padding and
   * the wrapper scrolls instead.
   */
  function framePadding(): string {
    // Edge-to-edge on touch: padding just frames slivers of the page
    // underneath on small screens.
    if (isTouchDevice()) return "0";
    const size = exportSize.value;
    if (!size) {
      return `${TOOLBAR_CLEARANCE}px ${FRAME_PADDING}px ${FRAME_PADDING}px`;
    }
    const viewport = visualBox.value ?? {
      width: window.innerWidth,
      height: window.innerHeight,
    };
    const spareWidth = viewport.width - 2 * FRAME_PADDING - size.width;
    const spareHeight =
      viewport.height - TOOLBAR_CLEARANCE - FRAME_PADDING - size.height;
    // Whole pixels, so the svg does not land on a half pixel and blur.
    const inline = FRAME_PADDING + Math.max(0, Math.floor(spareWidth / 2));
    const block = Math.max(0, Math.floor(spareHeight / 2));
    return `${TOOLBAR_CLEARANCE + block}px ${inline}px ${FRAME_PADDING + block}px`;
  }

  /** Filling the window: a column the chart is centered in. */
  const fillLayout = {
    display: "flex",
    "flex-direction": "column",
    "justify-content": "center",
  };

  /**
   * Drawn at an export size: rows that keep the height they ask for (a flex
   * column would shrink the svg to fit), from the top, since the padding
   * already centers a chart that fits, and a centered overflowing one would
   * have its top out of scrolling reach.
   */
  const sizedLayout = {
    display: "grid",
    "align-content": "start",
    overflow: "auto",
  };

  /** The visual box as CSS, for the wrapper and (as variables) the toolbar. */
  function visualBoxStyle(): Record<string, string> {
    const box = visualBox.value;
    if (!box) return { inset: "0" };
    return {
      top: `${box.top}px`,
      left: `${box.left}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      // ChartMenu pins its toolbar to the same box with these.
      "--chart-fullscreen-top": `${box.top}px`,
      "--chart-fullscreen-left": `${box.left}px`,
      "--chart-fullscreen-width": `${box.width}px`,
    };
  }

  /**
   * Critical fullscreen layout as inline styles (only while expanded).
   * Bound via `:style` on the chart wrapper so it always wins over the
   * scoped base rule and survives a missing stylesheet import.
   */
  const fullscreenStyle = computed<Record<string, string> | undefined>(() =>
    isFullscreen.value
      ? {
          position: "fixed",
          // Pinned to the visual viewport when the page is pinch-zoomed;
          // identical to inset: 0 otherwise.
          ...visualBoxStyle(),
          "z-index": "var(--cfasim-z-fullscreen, 1000)",
          background: "var(--color-bg-0, #fff)",
          color: "var(--color-text, inherit)",
          padding: framePadding(),
          "box-sizing": "border-box",
          ...(exportSize.value ? sizedLayout : fillLayout),
        }
      : undefined,
  );

  const teleportTarget = computed<string | HTMLElement>(
    () => opts.target?.() || "body",
  );

  return {
    isFullscreen,
    toggle,
    enter,
    exit,
    menuItem,
    exportSize,
    fullscreenStyle,
    teleportTarget,
  };
}
