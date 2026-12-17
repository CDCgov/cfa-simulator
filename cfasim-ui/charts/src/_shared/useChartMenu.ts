import { computed, nextTick, onScopeDispose, ref, type Ref } from "vue";
import type { ChartMenuItem } from "../ChartMenu/ChartMenu.vue";
import {
  canCopyToClipboard,
  copyCanvasPng,
  copyPng,
  copySvg,
  downloadCsv,
  saveCanvasPng,
  savePng,
  saveSvg,
  type SvgExportOptions,
} from "../ChartMenu/download.js";
import { useChartFullscreen } from "./useChartFullscreen.js";
import type { ChartMenuItemKey } from "./chartProps.js";

const COPY_ANNOUNCEMENT_MS = 2000;

/**
 * Reports a clipboard copy through the chart's polite live region: the menu
 * closes on the click, so the announcement is the only feedback. `copy` runs
 * `action` and announces "<what> copied to clipboard" or a failure.
 */
export function useCopyFeedback() {
  const announcement = ref("");
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function announce(text: string) {
    // Clear first so a repeat of the same message is announced again.
    announcement.value = "";
    await nextTick();
    announcement.value = text;
    clearTimeout(timer);
    timer = setTimeout(() => (announcement.value = ""), COPY_ANNOUNCEMENT_MS);
  }

  async function copy(action: () => Promise<void>, what: string) {
    try {
      await action();
      await announce(`${what} copied to clipboard`);
    } catch (error) {
      console.warn(`Could not copy the ${what} to the clipboard`, error);
      await announce("Could not copy to clipboard");
    }
  }

  onScopeDispose(() => clearTimeout(timer));

  return { announcement, copy };
}

/** `show(key)` for a `menuItems` prop: every item when the prop is unset. */
export function menuItemFilter(wanted: ChartMenuItemKey[] | undefined) {
  return (key: ChartMenuItemKey) => !wanted || wanted.includes(key);
}

export interface ExportMenuSource {
  /** Filename (without extension) for the save items. */
  filename: string;
  /** Names the copied thing in the live region, e.g. "Chart" or "Map". */
  subject: string;
  show: (key: ChartMenuItemKey) => boolean;
  /** `useCopyFeedback().copy`. */
  copy: (action: () => Promise<void>, what: string) => Promise<void>;
  svg: () => SVGSVGElement | null;
  /** Passed to every svg export, e.g. to `compose` a map's labels in. */
  exportOptions?: () => SvgExportOptions;
  /**
   * Readies the chart for an svg export (`useChartPartVisibility().showForExport`)
   * and resolves with what undoes it, or returns nothing when the chart is
   * ready as it is.
   */
  prepare?: () => Promise<() => void> | undefined;
  /**
   * A canvas-rendered chart: its PNG items read the canvas (already sized
   * at devicePixelRatio) and it has no SVG to offer, so the SVG items are
   * left out.
   */
  canvas?: () => HTMLCanvasElement | null;
}

/** A menu action that runs `run` on the element, when it is there. */
function withElement<T>(get: () => T | null, run: (el: T) => void) {
  return () => {
    const el = get();
    if (el) run(el);
  };
}

/** The Save PNG, Copy PNG, Save SVG, Copy SVG items, in that order. ChartMenu
 *  drops the copy items where the clipboard is unavailable. */
export function exportMenuItems(source: ExportMenuSource): ChartMenuItem[] {
  const { filename, subject, show, copy, svg, canvas } = source;
  // Spread into each export call, so a chart with nothing to add makes the
  // same call it always has.
  const options = (): [SvgExportOptions] | [] => {
    const exportOptions = source.exportOptions?.();
    return exportOptions ? [exportOptions] : [];
  };
  // The export reads the svg in the same task `prepare` resolves in, and
  // the chart is put back straight after.
  const withSvg = (run: (el: SVGSVGElement) => void) => () => {
    const act = (restore?: () => void) => {
      try {
        const el = svg();
        if (el) run(el);
      } finally {
        restore?.();
      }
    };
    const ready = source.prepare?.();
    if (ready) void ready.then(act);
    else act();
  };
  const items: ChartMenuItem[] = [];
  if (show("save-png")) {
    items.push({
      label: "Save PNG",
      icon: "image",
      action: canvas
        ? withElement(canvas, (el) => void saveCanvasPng(el, filename))
        : withSvg((el) => void savePng(el, filename, ...options())),
    });
  }
  if (show("copy-png")) {
    const what = `${subject} PNG`;
    items.push({
      label: "Copy PNG",
      icon: "copy",
      needsClipboard: true,
      action: canvas
        ? withElement(canvas, (el) => void copy(() => copyCanvasPng(el), what))
        : withSvg((el) => void copy(() => copyPng(el, ...options()), what)),
    });
  }
  if (canvas) return items;
  if (show("save-svg")) {
    items.push({
      label: "Save SVG",
      icon: "vector",
      action: withSvg((el) => saveSvg(el, filename, ...options())),
    });
  }
  if (show("copy-svg")) {
    items.push({
      label: "Copy SVG",
      icon: "copy",
      needsClipboard: true,
      action: withSvg(
        (el) => void copy(() => copySvg(el, ...options()), `${subject} SVG`),
      ),
    });
  }
  return items;
}

export interface ChartMenuOptions {
  filename: () => string | undefined;
  /** Which items to offer; every item when unset. */
  menuItems?: () => ChartMenuItemKey[] | undefined;
  /** Used as the menu's filename fallback when `filename` is unset. */
  legacyMenuLabel: () => boolean | string | undefined;
  /** Builds the CSV content for downloads. */
  getCsv: () => string;
  /** Whether a separate download link is rendered (and the CSV menu item should be hidden). */
  downloadLink: () => boolean | string | undefined;
  /** Whether a separate download button is rendered (and the CSV menu item should be hidden). */
  downloadButton?: () => boolean | string | undefined;
  /**
   * When true, prepends a Fullscreen menu item that toggles the chart
   * into a full-window view. The consumer binds the returned
   * `isFullscreen` class plus `fullscreenStyle` to its wrapper and wraps
   * it in a `<ChartFullscreenHost v-bind="fullscreenHost">`.
   */
  fullscreen?: boolean;
  /** Forwarded to `useChartFullscreen`: see its `target` option. */
  fullscreenTarget?: () => string | HTMLElement | undefined;
  /** Forwarded to `useChartFullscreen`: see its `requested` option. */
  fullscreenRequested?: () => boolean | undefined;
  /** Forwarded to `useChartFullscreen`: see its `onChange` option. */
  onFullscreenChange?: (expanded: boolean) => void;
  /** Forwarded to `useChartFullscreen`: see its `skipEscape` option. */
  skipEscape?: (event: KeyboardEvent) => boolean;
  /** Forwarded to `useChartFullscreen`: see its `nestsCharts` option. */
  nestsCharts?: boolean;
  /** The svg to export, for a chart that is not one svg. Default: `svgRef`. */
  exportSvg?: () => SVGSVGElement | null;
  /** Forwarded to `exportMenuItems`: see `ExportMenuSource.prepare`. */
  prepareExport?: () => Promise<() => void> | undefined;
}

/**
 * Computes the standard chart menu items (Fullscreen, copy and save as SVG
 * and PNG, Download CSV) plus the CSV-download-link state shared by every
 * chart. The export items stay on offer while the chart is expanded.
 */
export function useChartMenu(opts: ChartMenuOptions) {
  const svgRef = ref<SVGSVGElement | null>(null);
  const { announcement, copy } = useCopyFeedback();

  function resolvedFilename(): string {
    const f = opts.filename();
    if (f) return f;
    const menu = opts.legacyMenuLabel();
    return typeof menu === "string" ? menu : "chart";
  }

  const fullscreen = opts.fullscreen
    ? useChartFullscreen({
        target: opts.fullscreenTarget,
        requested: opts.fullscreenRequested,
        onChange: opts.onFullscreenChange,
        skipEscape: opts.skipEscape,
        nestsCharts: opts.nestsCharts,
        // The size fields come with the menu: see ChartMenu's toolbar.
        sizable: () => hasMenuItems.value,
      })
    : null;

  const items = computed<ChartMenuItem[]>(() => {
    const fname = resolvedFilename();
    const show = menuItemFilter(opts.menuItems?.());
    const out: ChartMenuItem[] = [];
    // Expanded, the toolbar's close button is the way back.
    if (fullscreen && show("fullscreen") && !fullscreen.isFullscreen.value) {
      out.push(fullscreen.menuItem.value);
    }
    out.push(
      ...exportMenuItems({
        filename: fname,
        subject: "Chart",
        show,
        copy,
        svg: opts.exportSvg ?? (() => svgRef.value),
        prepare: opts.prepareExport,
      }),
    );
    const buttonOn = opts.downloadButton?.();
    if (show("csv") && !opts.downloadLink() && !buttonOn) {
      out.push({
        label: "Download CSV",
        icon: "file",
        action: () => downloadCsv(opts.getCsv(), fname),
      });
    }
    return out;
  });

  // For placing the zoom reset beside the trigger. That only renders after an
  // interaction, so unlike ChartMenu this can read the clipboard directly.
  const hasMenuItems = computed(() =>
    items.value.some((item) => !item.needsClipboard || canCopyToClipboard()),
  );

  const downloadLinkText = computed<string | null>(() => {
    if (opts.downloadButton?.()) return null;
    const v = opts.downloadLink();
    if (!v) return null;
    return typeof v === "string" ? v : "Download data (CSV)";
  });

  const csvHref = computed<string | null>(() => {
    if (opts.downloadButton?.()) return null;
    if (!opts.downloadLink()) return null;
    return `data:text/csv;charset=utf-8,${encodeURIComponent(opts.getCsv())}`;
  });

  const downloadButtonText = computed<string | null>(() => {
    const v = opts.downloadButton?.();
    if (!v) return null;
    return typeof v === "string" ? v : "Download data (CSV)";
  });

  function triggerCsvDownload() {
    downloadCsv(opts.getCsv(), resolvedFilename());
  }

  return {
    svgRef: svgRef as Ref<SVGSVGElement | null>,
    items,
    hasMenuItems,
    /** Live-region text reporting a clipboard copy; empty otherwise. */
    announcement,
    downloadLinkText,
    csvHref,
    downloadButtonText,
    triggerCsvDownload,
    resolvedFilename,
    isFullscreen: fullscreen?.isFullscreen ?? ref(false),
    /** Size the expanded chart draws at; `null` fills the window. */
    exportSize: fullscreen?.exportSize ?? computed(() => null),
    fullscreenStyle: fullscreen?.fullscreenStyle ?? computed(() => undefined),
    fullscreenHost: fullscreen?.host ?? computed(() => ({ open: false })),
    exitFullscreen: fullscreen?.exit ?? (() => {}),
  };
}
