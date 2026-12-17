import {
  computed,
  inject,
  onMounted,
  onScopeDispose,
  onUnmounted,
  provide,
  ref,
  watch,
  type ComputedRef,
  type InjectionKey,
} from "vue";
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

/**
 * Where a chart's teleported floats (tooltips) belong. While the chart is
 * expanded that is its modal dialog: anything outside one is inert and
 * painted under it. ChartFullscreenHost provides it.
 */
export const chartFloatTargetKey =
  // A string, as for the chart defaults: the vega-lite entry bundles its own
  // copy of this module.
  "cfasim-ui:chart-float-target" as unknown as InjectionKey<
    ComputedRef<string | HTMLElement>
  >;

type UsesEscape = (event: KeyboardEvent) => boolean;

/** Adds a chart to those asked about an Escape before what is around it. */
const NESTED_ESCAPES_KEY =
  "cfasim-ui:nested-escapes" as unknown as InjectionKey<
    (usesEscape: UsesEscape) => void
  >;

const BODY = computed<string | HTMLElement>(() => "body");

/** The teleport target for a float rendered inside a chart. */
export function useChartFloatTarget(): ComputedRef<string | HTMLElement> {
  return inject(chartFloatTargetKey, BODY);
}

export interface ChartFullscreenOptions {
  /**
   * Reactive getter for where to teleport the expanded chart's dialog. A
   * CSS selector or element; the dialog stays beside the chart when unset.
   * A modal dialog is drawn in the top layer, so no ancestor's `transform`,
   * `overflow` or stacking context can trap or cover it wherever it sits.
   */
  target?: () => string | HTMLElement | undefined;
  /**
   * The chart's `fullscreen` prop: the state its parent asks for. The chart
   * follows each change to it.
   */
  requested?: () => boolean | undefined;
  /** Reports every change, for the chart's `update:fullscreen` event. */
  onChange?: (expanded: boolean) => void;
  /** Names the expanded chart's dialog. Defaults to "Expanded chart". */
  label?: string;
  /**
   * Escape presses to leave alone, such as the one that just closed this
   * chart's tooltip, so the chart stays expanded on that press.
   */
  skipEscape?: (event: KeyboardEvent) => boolean;
  /** Whether this holds charts, whose use of an Escape press comes first. */
  nestsCharts?: boolean;
  /**
   * Whether the expanded chart shows the toolbar's size fields. Without
   * them it fills the window, since a remembered size could not be changed.
   * Defaults to true.
   */
  sizable?: () => boolean;
}

/**
 * Tracks whether the chart is in "expanded" mode (fills the window). The
 * browser Fullscreen API isn't used, avoiding its restrictions
 * (user-gesture requirement, permission policy, iframe sandboxing).
 *
 * The chart binds `host` to a ChartFullscreenHost around its wrapper. While
 * expanded the host moves the wrapper into a modal `<dialog>`, which the
 * browser draws in the top layer (above every stacking context on the page,
 * positioned against the viewport whatever the ancestors do) and which makes
 * the rest of the page inert.
 *
 * `fullscreenStyle` returns the critical layout as an *inline* style
 * object. Inline styles outrank any class rule regardless of stylesheet
 * source order, so they beat each chart's scoped `position: relative`
 * base rule (equal specificity, and the scoped rule often loads last)
 * and still work even if the consumer never imported the package CSS.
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
    opts.onChange?.(value);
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

  // An Escape that closed something else (a tooltip, a menu) is followed by
  // the dialog's own `cancel` for the same press, which has to be left
  // alone too.
  let escapeSkipped = false;

  const escapes = new WeakSet<Event>();
  const nested = new Set<UsesEscape>();
  // `escapes`, for when this chart has already collapsed on the press.
  const addToOuter = inject(NESTED_ESCAPES_KEY, undefined);
  addToOuter?.(
    (e) => isFullscreen.value || escapes.has(e) || !!opts.skipEscape?.(e),
  );
  if (opts.nestsCharts) {
    provide(NESTED_ESCAPES_KEY, (usesEscape) => {
      nested.add(usesEscape);
      onScopeDispose(() => nested.delete(usesEscape));
    });
  }

  function skipEscape(e: KeyboardEvent): boolean {
    if (opts.skipEscape?.(e)) return true;
    if (Array.from(nested).some((usesEscape) => usesEscape(e))) return true;
    // Skip when Esc is closing a menu/dialog layered on top of us so we
    // don't collapse the chart at the same time. Reka's dropdown menu
    // uses a document-level Esc listener and doesn't call preventDefault,
    // so checking the event target is the most reliable signal.
    const t = e.target;
    return (
      t instanceof Element &&
      t.closest('[role="menu"], [role="dialog"]') !== null
    );
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== "Escape" || !isFullscreen.value) return;
    if (skipEscape(e)) {
      escapeSkipped = true;
      setTimeout(() => (escapeSkipped = false));
      return;
    }
    escapes.add(e);
    setExpanded(false);
  }

  /**
   * The dialog's `cancel`: the Escape `onKey` just saw, or a close request
   * with no key behind it (Android's back gesture). The dialog closes with
   * the state rather than on its own, so the two cannot drift.
   */
  function onCancel(e: Event) {
    e.preventDefault();
    if (!escapeSkipped) setExpanded(false);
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
    if (opts.requested?.()) setExpanded(true);
  });
  if (opts.requested) {
    watch(opts.requested, (requested) => setExpanded(Boolean(requested)));
  }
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

  /** Bound to the chart's ChartFullscreenHost with `v-bind`. */
  const host = computed(() => ({
    open: isFullscreen.value,
    target: opts.target?.(),
    label: opts.label,
    onCancel,
    // The browser can close the dialog itself, when a `cancel` could not
    // be prevented.
    onClose: exit,
  }));

  return {
    isFullscreen,
    toggle,
    enter,
    exit,
    menuItem,
    exportSize,
    fullscreenStyle,
    host,
  };
}
