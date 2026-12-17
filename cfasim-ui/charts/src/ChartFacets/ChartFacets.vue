<script setup lang="ts" generic="Facet">
import { computed, ref } from "vue";
import ChartMenu from "../ChartMenu/ChartMenu.vue";
import ChartSizeControls from "../ChartMenu/ChartSizeControls.vue";
import { useChartDefaults } from "../_shared/chartDefaults.js";
import {
  createFacetGroup,
  FACET_LEFT_PADDING,
} from "../_shared/chartFacets.js";
import ChartControls from "../_shared/ChartControls.vue";
import {
  menuStyle,
  MENU_CORNER_WIDTH,
  useChartControls,
  type ChartControlsPosition,
} from "../_shared/chartControls.js";
import ChartFullscreenHost from "../_shared/ChartFullscreenHost.vue";
import {
  CHART_MENU_ITEM_KEYS,
  type ChartMenuItemKey,
  type TitleStyle,
} from "../_shared/chartProps.js";
import ChartText from "../_shared/ChartText.vue";
import { resolveCsvOverride } from "../_shared/seriesCsv.js";
import { useChartMenu } from "../_shared/useChartMenu.js";
import {
  CARTESIAN_LEFT_PADDING,
  CARTESIAN_RIGHT_PADDING,
  headerWithControls,
  mergeTextStyle,
  NOTE_BOTTOM_INSET,
  NOTE_DEFAULTS,
  SUBTITLE_DEFAULTS,
  TITLE_FONT_WEIGHT,
  wrapStyledText,
} from "../_shared/useChartPadding.js";
import {
  useChartPartVisibility,
  type ChartPartVisibility,
} from "../_shared/useChartPartVisibility.js";
import { useChartSize } from "../_shared/useChartSize.js";
import { useChartFontFamily } from "../_shared/xAxis.js";
import ChartFacetPanel from "./ChartFacetPanel.vue";
import ChartFacetsLegend from "./ChartFacetsLegend.vue";
import { composeFacetsSvg, mergeFacetCsvs } from "./facetsExport.js";
import { useFacetsLegend } from "./facetsLegend.js";

export interface ChartFacetsProps<Facet> {
  /** One entry per panel, passed to the default slot as `facet`. */
  facets: readonly Facet[];
  /**
   * Panels per row. When omitted, as many as fit at `minPanelWidth`, up to
   * one row of them all.
   */
  columns?: number;
  /**
   * Narrowest a panel gets before the panels wrap to another row, in
   * pixels, not counting the y axis. Ignored when `columns` is set.
   */
  minPanelWidth?: number;
  /** Draw every panel on one x range, and zoom them together. */
  sharedX?: boolean;
  /**
   * Draw every panel on one y range, with the y axis labeled on the first
   * panel of each row only. When false, every panel labels its y axis, and
   * so do horizontal bar charts whose categories differ.
   */
  sharedY?: boolean;
  /**
   * Draw one legend for the group in place of one in every panel. Marks
   * with the same legend label share an item, and toggling or highlighting
   * it applies to every panel.
   */
  sharedLegend?: boolean;
  /** Space between the group's legend and the panels, in pixels. */
  legendGap?: number;
  /** Space between the panels' axis labels and the note, in pixels. */
  noteGap?: number;
  /**
   * Title of the whole group, over the legend and the panels. Wraps to the
   * group's width, and `\n` forces a line break.
   */
  title?: string;
  /** Defaults: font-size 16, line-height 20, font-weight 600. */
  titleStyle?: TitleStyle;
  /** Secondary text under the title, wrapped like it. */
  subtitle?: string;
  /** Defaults: font-size 12, line-height 16, and the title's `align`. */
  subtitleStyle?: TitleStyle;
  /** Text under the panels: a source, a caveat, a method. */
  note?: string;
  /** Defaults: font-size 11, line-height 14. */
  noteStyle?: TitleStyle;
  /**
   * When the title is drawn. `"expanded"` leaves it off the page, for a page
   * that states it itself, and draws it in the expanded view and in the
   * images the menu saves or copies. Defaults to `"always"`.
   */
  showTitle?: ChartPartVisibility;
  /** When the subtitle is drawn, as `showTitle`. Defaults to `showTitle`. */
  showSubtitle?: ChartPartVisibility;
  /** When the note is drawn, as `showTitle`. Defaults to `"always"`. */
  showNote?: ChartPartVisibility;
  /**
   * Side of the `controls` slot. `"right"` (default) is the end of the
   * title's line, or a row under the title and subtitle when that line has
   * no room. `"left"` is always that row, in line with the title.
   */
  controlsPosition?: ChartControlsPosition;
  /** Accessible name of the group of charts. Defaults to `title`. */
  ariaLabel?: string;
  /**
   * Show a menu for the whole group: expand it, save or copy it as one
   * image, and download the data of every panel. The charts inside then
   * have no menu unless they set `menu`.
   */
  menu?: boolean | string;
  /** Which menu items to offer. Default: all of them. */
  menuItems?: ChartMenuItemKey[];
  /** Filename (without extension) of the downloads. */
  filename?: string;
  /**
   * Custom CSV content for the Download CSV item. By default the panels'
   * CSVs are stacked, with a `facet` column that has each chart's `title`.
   */
  csv?: string | (() => string);
  /** Whether the group is expanded to fill the window (`v-model:fullscreen`). */
  fullscreen?: boolean;
  /** Where to teleport the expanded group's dialog. */
  fullscreenTarget?: string | HTMLElement;
}

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<ChartFacetsProps<Facet>>(), {
  minPanelWidth: 160,
  sharedX: true,
  sharedY: true,
  sharedLegend: true,
  legendGap: 0,
  noteGap: 6,
  menu: true,
});

const emit = defineEmits<{
  (e: "update:fullscreen", expanded: boolean): void;
}>();

defineSlots<{
  /** The chart for one facet. */
  default(props: { facet: Facet; index: number }): unknown;
  /**
   * Controls for the group, such as a switch or a select, in its header.
   * They stay with the group when it expands, and out of its images.
   */
  controls?(): unknown;
}>();

const TITLE_DEFAULTS = {
  fontSize: 16,
  lineHeight: 20,
  fontWeight: TITLE_FONT_WEIGHT,
};
/** Space between rows of panels. */
const ROW_GAP = 16;
/** Space under the title and subtitle. */
const HEADER_GAP = 16;
/** Width to height the panels of an expanded group aim for. */
const PANEL_ASPECT = 1.5;
/** Below this an expanded group scrolls instead of shrinking its panels. */
const MIN_PANEL_HEIGHT = 120;
/** Drawn at until measured (server render, first pass), like a chart. */
const FALLBACK_WIDTH = 400;
/** Height over the panels that keeps their corners clear of that trigger. */
const MENU_HEIGHT = 32;

const group = createFacetGroup({
  sharedX: () => props.sharedX,
  sharedY: () => props.sharedY,
  sharedLegend: () => props.sharedLegend,
  panelHeight: () => panelHeight.value,
  hasMenu: () => !!props.menu,
});

const partVisibility = useChartPartVisibility({
  redrawsForExport: () => controlsSize.value !== null,
});
const titleShown = partVisibility.shown(() => props.showTitle);
const subtitleShown = partVisibility.shown(
  () => props.showSubtitle ?? props.showTitle,
);
const noteShown = partVisibility.shown(() => props.showNote);

/** The asked-for menu items, less those the panels cannot give content to. */
const offeredMenuItems = computed(() =>
  (props.menuItems ?? CHART_MENU_ITEM_KEYS).filter((key) => {
    if (key === "fullscreen") return true;
    if (key === "csv") {
      return props.csv !== undefined || group.charts.value.length > 0;
    }
    return Array.from(group.guests).every((guest) => guest.isOneSvg);
  }),
);

const frameRef = ref<HTMLElement | null>(null);
const {
  items: menuItems,
  hasMenuItems,
  announcement,
  isFullscreen,
  exportSize,
  fullscreenStyle,
  fullscreenHost,
  exitFullscreen,
} = useChartMenu({
  filename: () => props.filename,
  menuItems: () => offeredMenuItems.value,
  legacyMenuLabel: () => props.menu,
  getCsv: toCsv,
  downloadLink: () => undefined,
  fullscreen: true,
  fullscreenTarget: () => props.fullscreenTarget,
  fullscreenRequested: () => props.fullscreen,
  onFullscreenChange: (expanded) => {
    partVisibility.expanded.value = expanded;
    emit("update:fullscreen", expanded);
  },
  nestsCharts: true,
  exportSvg: () => frameRef.value && composeFacetsSvg(frameRef.value),
  prepareExport: partVisibility.showForExport,
});

function toCsv(): string {
  return (
    resolveCsvOverride(props.csv) ??
    mergeFacetCsvs(
      group.charts.value.map((chart) => ({
        label:
          chart.props.title ??
          chart.props.ariaLabel ??
          String(chart.panelIndex() + 1),
        csv: chart.csv(),
      })),
    )
  );
}

const { containerRef, widthProbeRef, measuredWidth, measuredHeight } =
  useChartSize({ isFullscreen: () => isFullscreen.value });
const width = computed(
  () => exportSize.value?.width ?? (measuredWidth.value || FALLBACK_WIDTH),
);
/** Height to fill while expanded. */
const expandedHeight = computed(() =>
  isFullscreen.value ? (exportSize.value?.height ?? measuredHeight.value) : 0,
);

// The text lines up with the plot of the first panel, like a chart's title.
const firstChart = computed(() => group.charts.value[0]);
const left = computed(() => firstChart.value?.headerLeft() ?? 0);
// Wrapped by the most `left` can be: expanded, the panels' height follows
// from the rows of text, and `left` can follow from that height.
const leftLimit = computed(
  () =>
    firstChart.value?.headerLeftLimit() ?? CARTESIAN_LEFT_PADDING.withYLabel,
);

const legend = useFacetsLegend(group, {
  shown: () => props.sharedLegend,
  width: () => width.value - leftLimit.value,
});
const textBounds = computed(() => {
  const right = width.value - CARTESIAN_RIGHT_PADDING;
  return {
    left: left.value,
    right,
    top: 0,
    bottom: 0,
    width: right - left.value,
    height: 0,
  };
});

const chartDefaults = useChartDefaults(props);
const titleStyle = computed(() =>
  mergeTextStyle(TITLE_DEFAULTS, chartDefaults.titleStyle.value),
);
const subtitleStyle = computed(() =>
  mergeTextStyle(SUBTITLE_DEFAULTS, chartDefaults.subtitleStyle.value),
);
const noteStyle = computed(() =>
  mergeTextStyle(NOTE_DEFAULTS, chartDefaults.noteStyle.value),
);

const textWidth = computed(
  () => width.value - leftLimit.value - CARTESIAN_RIGHT_PADDING,
);
const fontFamily = useChartFontFamily(() => frameRef.value);

function wrappedLines(
  text: string | undefined,
  style: { fontSize: number; fontWeight: number | string },
  reserved = 0,
) {
  return wrapStyledText(text, {
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    width: textWidth.value - reserved,
    fontFamily: fontFamily.value,
  });
}

const { size: controlsSize, controls } = useChartControls({
  position: () => props.controlsPosition,
  hasMenu: () => !!props.menu && hasMenuItems.value,
  isFullscreen: () => isFullscreen.value,
  exporting: () => partVisibility.exporting.value,
});

const header = computed(() => {
  const menuWidth = props.menu ? MENU_CORNER_WIDTH : 0;
  const title = wrappedLines(
    titleShown.value ? props.title : undefined,
    titleStyle.value,
    menuWidth,
  ).join("\n");
  const { height, ...layout } = headerWithControls({
    title,
    titleStyle: titleStyle.value,
    subtitleStyle: subtitleStyle.value,
    wrapSubtitle: (reserved) =>
      wrappedLines(
        subtitleShown.value ? props.subtitle : undefined,
        subtitleStyle.value,
        Math.max(menuWidth, reserved),
      ),
    controls: controls.value,
    width: textWidth.value,
    paddingRight: CARTESIAN_RIGHT_PADDING,
    fontFamily: fontFamily.value,
  });
  // Room for the last line's descenders.
  return { title, ...layout, height: height && height + 4 };
});

const note = computed(() => {
  const lines = wrappedLines(
    noteShown.value ? props.note : undefined,
    noteStyle.value,
  );
  const height = lines.length * noteStyle.value.lineHeight;
  return { lines, height: height && height + NOTE_BOTTOM_INSET };
});

/** Pulls what follows the panels up into the blank space at their bottom. */
const bottomSlack = computed(() => {
  const slacks = group.charts.value.map((chart) => chart.bottomSlack());
  return slacks.length > 0 ? Math.min(...slacks) : 0;
});
const hasBottomLegend = computed(
  () => legend.atBottom.value && legend.height.value > 0,
);
const legendMargin = computed(() =>
  hasBottomLegend.value
    ? { marginTop: `${props.legendGap - bottomSlack.value}px` }
    : { marginBottom: `${props.legendGap}px` },
);
const noteMargin = computed(
  () => props.noteGap - (hasBottomLegend.value ? 0 : bottomSlack.value),
);

/** Height left for the rows of panels while expanded. */
const rowsHeight = computed(() => {
  let available = expandedHeight.value;
  for (const { height, gap } of [
    { height: header.value.height, gap: HEADER_GAP },
    {
      height: legend.height.value,
      gap: props.legendGap - (hasBottomLegend.value ? bottomSlack.value : 0),
    },
    { height: note.value.height, gap: noteMargin.value },
  ]) {
    if (height > 0) available -= height + gap;
  }
  return available;
});

/** Whether the y labels of a row's first panel stand for all of them. */
const labelsYOnce = computed(
  () => props.sharedY && !group.yCategoriesDiffer.value,
);

/** Extra width of a panel that draws the y axis over one that does not. */
const yAxisExtra = computed(() =>
  Math.max(0, group.yAxisWidth.value - FACET_LEFT_PADDING),
);

function rowHeight(columns: number): number {
  const rows = Math.ceil(props.facets.length / columns);
  return (rowsHeight.value - (rows - 1) * ROW_GAP) / rows;
}

/** The column count, up to `most`, that fits the largest panels. */
function bestColumnCount(most: number): number {
  let best = 1;
  let largest = -Infinity;
  for (let columns = 1; columns <= most; columns++) {
    const panelWidth = width.value / columns;
    const size = Math.min(panelWidth / PANEL_ASPECT, rowHeight(columns));
    if (size > largest) {
      best = columns;
      largest = size;
    }
  }
  return best;
}

const columnCount = computed(() => {
  if (props.columns !== undefined) {
    return Math.max(1, Math.floor(props.columns) || 1);
  }
  const count = Math.max(1, props.facets.length);
  // Not measured yet: one row.
  if (measuredWidth.value === 0) return count;
  const isExpanded = expandedHeight.value > 0;
  // Expanded, the axis width can follow from the panels' height, and so
  // from this count.
  const axis = isExpanded ? leftLimit.value : yAxisExtra.value;
  const fit = labelsYOnce.value
    ? (width.value - axis) / props.minPanelWidth
    : width.value / (props.minPanelWidth + axis);
  const most = Math.min(count, Math.max(1, Math.floor(fit)));
  return isExpanded ? bestColumnCount(most) : most;
});

const panelHeight = computed(() => {
  if (expandedHeight.value === 0 || props.facets.length === 0) return undefined;
  return Math.max(MIN_PANEL_HEIGHT, Math.floor(rowHeight(columnCount.value)));
});

// The first column is wider by the y axis, so every plot is equally wide.
const gridTemplateColumns = computed(() => {
  const count = columnCount.value;
  if (!labelsYOnce.value || count === 1)
    return `repeat(${count}, minmax(0, 1fr))`;
  const extra = yAxisExtra.value;
  return `calc(${extra}px + (100% - ${extra}px) / ${count}) repeat(${count - 1}, minmax(0, 1fr))`;
});

/** The panel whose corner the menu's trigger is over, or -1. */
const panelUnderMenu = computed(() => {
  if (!props.menu || !hasMenuItems.value || isFullscreen.value) return -1;
  const headerHeight = header.value.height && header.value.height + HEADER_GAP;
  const legendHeight = legend.atBottom.value ? 0 : legend.height.value;
  if (headerHeight + legendHeight >= MENU_HEIGHT) return -1;
  return Math.min(columnCount.value, props.facets.length) - 1;
});

/** Whether that panel has a menu button there too, so one has to move. */
const needsMenuRow = computed(() =>
  [
    ...group.charts.value.filter((chart) => chart.props.menu),
    ...Array.from(group.guests).filter((guest) => guest.hasMenu()),
  ].some((chart) => chart.panelIndex() === panelUnderMenu.value),
);

const groupLabel = computed(() => props.ariaLabel ?? props.title);
</script>

<template>
  <ChartFullscreenHost v-bind="fullscreenHost" label="Expanded charts">
    <div
      ref="containerRef"
      v-bind="$attrs"
      class="chart-facets"
      :class="{
        'is-fullscreen': isFullscreen,
        'is-export-sized': exportSize !== null,
      }"
      :role="groupLabel ? 'group' : undefined"
      :aria-label="groupLabel"
      :style="[
        fullscreenStyle,
        // From the top, so panels too tall for the window scroll into reach.
        isFullscreen && { overflow: 'auto', justifyContent: 'flex-start' },
        needsMenuRow && { paddingTop: `${MENU_HEIGHT}px` },
      ]"
    >
      <div ref="widthProbeRef" class="chart-facets-probe" />
      <ChartMenu
        v-if="menu || isFullscreen"
        :items="menu ? menuItems : []"
        :is-fullscreen="isFullscreen"
        :status="announcement"
        :style="menuStyle(header.placed, isFullscreen)"
        @close="exitFullscreen"
      >
        <template #toolbar>
          <ChartSizeControls :size="{ width, height: expandedHeight }" />
        </template>
      </ChartMenu>
      <div class="chart-sr-only" aria-live="polite">
        {{
          announcement || (isFullscreen ? "Charts expanded to fill window" : "")
        }}
      </div>
      <div
        ref="frameRef"
        class="chart-facets-frame"
        :style="{ width: exportSize ? `${exportSize.width}px` : undefined }"
      >
        <ChartControls
          v-if="$slots.controls"
          :placed="header.placed"
          :position="controlsPosition"
          :left="left"
          :right="textBounds.right"
          @resize="controlsSize = $event"
        >
          <slot name="controls" />
        </ChartControls>
        <svg
          v-if="header.height > 0"
          class="chart-facets-text"
          :width="width"
          :height="header.height"
          :style="{ marginBottom: `${HEADER_GAP}px` }"
        >
          <ChartText
            :title="header.title"
            :title-style="titleStyle"
            :subtitle-lines="header.subtitleLines"
            :subtitle-style="subtitleStyle"
            :note-lines="[]"
            :bounds="textBounds"
            :top="header.textTop"
            :height="header.height"
          />
        </svg>
        <ChartFacetsLegend
          v-if="sharedLegend && !legend.atBottom.value"
          :group="group"
          :legend="legend"
          :width="width"
          :left="left"
          :style="legendMargin"
        />
        <div
          class="chart-facets-grid"
          :style="{ gridTemplateColumns, rowGap: `${ROW_GAP}px` }"
        >
          <ChartFacetPanel
            v-for="(facet, index) in facets"
            :key="index"
            :group="group"
            :index="index"
            :shows-y-axis="!labelsYOnce || index % columnCount === 0"
            :is-under-menu="index === panelUnderMenu && !needsMenuRow"
          >
            <slot :facet="facet" :index="index" />
          </ChartFacetPanel>
        </div>
        <ChartFacetsLegend
          v-if="sharedLegend && legend.atBottom.value"
          :group="group"
          :legend="legend"
          :width="width"
          :left="left"
          :style="legendMargin"
        />
        <svg
          v-if="note.height > 0"
          class="chart-facets-text"
          :width="width"
          :height="note.height"
          :style="{ marginTop: `${noteMargin}px` }"
        >
          <ChartText
            :subtitle-lines="[]"
            :note-lines="note.lines"
            :note-style="noteStyle"
            :bounds="textBounds"
            :height="note.height"
          />
        </svg>
      </div>
    </div>
  </ChartFullscreenHost>
</template>

<style scoped>
.chart-facets {
  position: relative;
  width: 100%;
}

/* Out of flow before the script pins it, too. */
.chart-facets-probe {
  position: absolute;
}

/* The auto margins center an expanded group that is shorter than the window. */
.chart-facets-frame {
  display: flex;
  flex: none;
  flex-direction: column;
  margin-block: auto;
}

.chart-facets-grid {
  display: grid;
}

.chart-facets-text {
  display: block;
}
</style>
