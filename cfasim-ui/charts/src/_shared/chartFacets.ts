import {
  computed,
  inject,
  onScopeDispose,
  provide,
  shallowReactive,
  shallowRef,
  type ComputedRef,
  type InjectionKey,
  type ShallowRef,
  type WritableComputedRef,
} from "vue";
import type { ChartCommonProps } from "./chartProps.js";
import { isFacetLegendItem, type InlineLegendItem } from "./inlineLegend.js";
import type { resolveLabelStyle } from "./useChartPadding.js";

export interface FacetExtent {
  min: number;
  max: number;
}

/** Space kept above and below a plot, in pixels. */
export interface FacetVerticalPadding {
  top: number;
  bottom: number;
}

/** What a chart's bottom padding leaves blank under tick labels alone. */
export const FACET_BOTTOM_SLACK = 10;

/** Left padding of a panel that leaves its y axis to the row's first one. */
export const FACET_LEFT_PADDING = 8;

/** Props the group reads off a chart as they are. */
export type FacetChartProps = Pick<
  ChartCommonProps,
  | "title"
  | "ariaLabel"
  | "menu"
  | "legendLayout"
  | "legendPosition"
  | "legendToggle"
  | "legendHighlight"
>;

/** A chart's part in the legend its group draws. */
export interface FacetChartLegend {
  items: () => readonly InlineLegendItem[];
  labelStyle: () => ReturnType<typeof resolveLabelStyle>;
  hiddenLabels: () => readonly string[];
  setHidden: (labels: string[]) => void;
  /** Reports a click on one of `items`. */
  click: (label: string) => void;
}

/**
 * What a chart tells the `ChartFacets` around it. The group combines each of
 * these into its value of the same name, so none may depend on that value.
 * The axis width may depend on the extents.
 */
export interface FacetChart {
  /** X extent of this chart alone, in the units its axis shows. */
  xExtent: () => FacetExtent | null;
  /** Y extent of this chart alone. */
  yExtent: () => FacetExtent | null;
  /** Y extent of this chart alone within the zoomed x-window. */
  visibleYExtent: () => FacetExtent | null;
  hasDateX: () => boolean;
  /** Left padding the chart takes with its y axis drawn. */
  yAxisWidth: () => number;
  /** Null while the chart is expanded out of the group. */
  verticalPadding: () => FacetVerticalPadding | null;
  /** Left edge of the text over the plot. */
  headerLeft: () => number;
  /** The most `headerLeft` can be, for wrapping. Never from the height. */
  headerLeftLimit: () => number;
  /** Categories on the y axis; null when it has values. */
  yCategories: () => readonly string[] | null;
  /** Blank space under the chart's axis labels, for the group's note to use. */
  bottomSlack: () => number;
  csv: () => string;
  legend: FacetChartLegend;
}

/** A chart the group knows of, and the panel it is in. */
export interface PanelChart extends FacetChart {
  props: FacetChartProps;
  panelIndex: () => number;
}

/** A chart laid out in a panel that takes no part in the shared axes. */
export interface FacetGuest {
  hasMenu: () => boolean;
  /** Whether the group's image can have all of it: one svg, and no HTML. */
  isOneSvg: boolean;
}

export interface PanelGuest extends FacetGuest {
  panelIndex: () => number;
}

/** State the charts of one `ChartFacets` share. Extents are null when not shared. */
export interface FacetGroup {
  /** In panel order, whatever order they mounted in. */
  charts: ComputedRef<readonly PanelChart[]>;
  register: (chart: PanelChart) => void;
  guests: ReadonlySet<PanelGuest>;
  registerGuest: (guest: PanelGuest) => void;
  sharesX: ComputedRef<boolean>;
  sharesY: ComputedRef<boolean>;
  sharesLegend: ComputedRef<boolean>;
  xExtent: ComputedRef<FacetExtent | null>;
  yExtent: ComputedRef<FacetExtent | null>;
  visibleYExtent: ComputedRef<FacetExtent | null>;
  hasDateX: ComputedRef<boolean>;
  zoomX: ShallowRef<FacetExtent | null>;
  zoomY: ShallowRef<FacetExtent | null>;
  yAxisWidth: ComputedRef<number>;
  /** Whether one chart's y labels cannot stand for another's. */
  yCategoriesDiffer: ComputedRef<boolean>;
  verticalPadding: ComputedRef<FacetVerticalPadding>;
  /** Height each chart draws at while the group is expanded. */
  panelHeight: ComputedRef<number | undefined>;
  /** Whether the group has a menu, so its charts need none by default. */
  hasMenu: ComputedRef<boolean>;
  hiddenLabels: ShallowRef<string[]>;
  highlightedLabel: ShallowRef<string | null>;
}

/** A chart's place in its group. */
export interface FacetPanel {
  group: FacetGroup;
  index: () => number;
  showsYAxis: () => boolean;
  /** Whether the group's menu button is over this panel's corner. */
  isUnderMenu: () => boolean;
}

// A string, as for the chart defaults: the vega-lite entry bundles its own
// copy of this module.
const FACET_PANEL_KEY =
  "cfasim-ui:facet-panel" as unknown as InjectionKey<FacetPanel>;

export function createFacetGroup(options: {
  sharedX: () => boolean;
  sharedY: () => boolean;
  sharedLegend: () => boolean;
  panelHeight: () => number | undefined;
  hasMenu: () => boolean;
}): FacetGroup {
  const mounted = shallowReactive(new Set<PanelChart>());
  const charts = computed(() =>
    Array.from(mounted).sort((a, b) => a.panelIndex() - b.panelIndex()),
  );
  const guests = shallowReactive(new Set<PanelGuest>());

  function combinedExtent(
    isShared: () => boolean,
    extentOf: (chart: FacetChart) => FacetExtent | null,
  ) {
    return computed<FacetExtent | null>((previous) => {
      if (!isShared()) return null;
      let min = Infinity;
      let max = -Infinity;
      for (const chart of charts.value) {
        const extent = extentOf(chart);
        if (!extent) continue;
        min = Math.min(min, extent.min);
        max = Math.max(max, extent.max);
      }
      if (min > max) return null;
      // The same object for the same range, so a change inside one panel's
      // range does not redraw the others.
      if (previous?.min === min && previous.max === max) return previous;
      return { min, max };
    });
  }

  return {
    charts,
    register(chart) {
      mounted.add(chart);
      onScopeDispose(() => mounted.delete(chart));
    },
    guests,
    registerGuest(guest) {
      guests.add(guest);
      onScopeDispose(() => guests.delete(guest));
    },
    sharesX: computed(options.sharedX),
    sharesY: computed(options.sharedY),
    sharesLegend: computed(options.sharedLegend),
    xExtent: combinedExtent(options.sharedX, (chart) => chart.xExtent()),
    yExtent: combinedExtent(options.sharedY, (chart) => chart.yExtent()),
    visibleYExtent: combinedExtent(options.sharedY, (chart) =>
      chart.visibleYExtent(),
    ),
    hasDateX: computed(
      () => options.sharedX() && charts.value.some((chart) => chart.hasDateX()),
    ),
    zoomX: shallowRef(null),
    zoomY: shallowRef(null),
    yAxisWidth: computed(() =>
      Math.max(0, ...charts.value.map((chart) => chart.yAxisWidth())),
    ),
    yCategoriesDiffer: computed(() => {
      const keys = charts.value.map((chart) =>
        JSON.stringify(chart.yCategories()),
      );
      return new Set(keys).size > 1;
    }),
    verticalPadding: computed(() => {
      let top = 0;
      let bottom = 0;
      for (const chart of charts.value) {
        const padding = chart.verticalPadding();
        if (!padding) continue;
        top = Math.max(top, padding.top);
        bottom = Math.max(bottom, padding.bottom);
      }
      return { top, bottom };
    }),
    panelHeight: computed(options.panelHeight),
    hasMenu: computed(options.hasMenu),
    hiddenLabels: shallowRef([]),
    highlightedLabel: shallowRef(null),
  };
}

export function provideFacetPanel(panel: FacetPanel): void {
  provide(FACET_PANEL_KEY, panel);
}

/** The facet panel a chart is drawn in, if any. */
function useFacetPanel(): FacetPanel | undefined {
  return inject(FACET_PANEL_KEY, undefined);
}

/** Tells the `ChartFacets` around a chart, if any, that it is in a panel. */
export function useFacetGuest(guest: FacetGuest): void {
  const panel = useFacetPanel();
  panel?.group.registerGuest({ ...guest, panelIndex: panel.index });
}

/**
 * A chart's state that is the group's while `shared` returns the group's
 * ref for it, else its own.
 */
export function useFacetState<T>(
  shared: () => ShallowRef<T> | undefined,
  initial: T,
): WritableComputedRef<T> {
  const own = shallowRef(initial) as ShallowRef<T>;
  return computed({
    get: () => (shared() ?? own).value,
    set: (value) => {
      (shared() ?? own).value = value;
    },
  });
}

/**
 * A chart's zoom window on one axis: the group's while that axis is shared,
 * else its own. `offset` is what the chart's axis adds to its internal
 * units, since panels can differ in it.
 */
export function useFacetZoom(
  shared: () => ShallowRef<FacetExtent | null> | undefined,
  offset: () => number = () => 0,
): WritableComputedRef<FacetExtent | null> {
  const zoom = useFacetState(shared, null);
  // The chart's own window needs no conversion, so it gets no rounding.
  const shift = () => (shared() ? offset() : 0);
  return computed({
    get: () => shiftExtent(zoom.value, -shift()),
    set: (extent) => {
      zoom.value = shiftExtent(extent, shift());
    },
  });
}

/**
 * What a chart takes from the `ChartFacets` around it, if any.
 * `standsAlone` says when the chart is out of its place in the group
 * (expanded, or exported), and so draws all of itself.
 */
export function useFacetMember(
  props: FacetChartProps,
  standsAlone: () => boolean,
) {
  const panel = useFacetPanel();
  const group = panel?.group;
  const isFacet = computed(() => !!panel && !standsAlone());
  const showsYAxis = computed(() => !isFacet.value || panel!.showsYAxis());
  const sharesLegend = () => !!group?.sharesLegend.value;
  return {
    group,
    isFacet,
    showsYAxis,
    isUnderMenu: () => isFacet.value && panel!.isUnderMenu(),
    register: (chart: FacetChart) =>
      group?.register({ ...chart, props, panelIndex: panel!.index }),
    /** Whether the chart has a menu: not under its group's, by default. */
    menuShown: computed(() => props.menu ?? !group?.hasMenu.value),
    /** The group's zoom window along an axis its charts share. */
    zoomWindow: (axis: "x" | "y") => {
      if (axis === "x") return group?.sharesX.value ? group.zoomX : undefined;
      return group?.sharesY.value ? group.zoomY : undefined;
    },
    hiddenLabels: useFacetState<string[]>(
      () => (sharesLegend() ? group!.hiddenLabels : undefined),
      [],
    ),
    highlightedLabel: useFacetState<string | null>(
      () => (sharesLegend() ? group!.highlightedLabel : undefined),
      null,
    ),
    /** The legend items the chart draws, less those the group's legend has. */
    legendItems: (items: InlineLegendItem[]) =>
      isFacet.value && sharesLegend()
        ? items.filter((item) => !isFacetLegendItem(item))
        : items,
    leftPadding: (alone: () => number) => {
      if (!isFacet.value) return alone();
      return showsYAxis.value ? group!.yAxisWidth.value : FACET_LEFT_PADDING;
    },
    minVerticalPadding: () =>
      isFacet.value ? group!.verticalPadding.value : undefined,
  };
}

export function shiftExtent<T extends FacetExtent | null>(
  extent: T,
  by: number,
): T {
  if (!extent || by === 0) return extent;
  return { ...extent, min: extent.min + by, max: extent.max + by };
}
