import { computed, useId } from "vue";
import type { ChartBaseProps } from "./chartProps.js";
import { useChartDefaults, type ChartDefaults } from "./chartDefaults.js";
import {
  resolveLabelStyle,
  AXIS_LABEL_FONT_SIZE,
  TICK_LABEL_FONT_SIZE,
  TICK_LABEL_OPACITY,
  LEGEND_FONT_SIZE,
} from "./useChartPadding.js";

/**
 * Computeds derived purely from `ChartBaseProps`, shared verbatim by
 * every cartesian chart. Pass the component's reactive `props` object;
 * property reads inside the computeds track as usual.
 */
export function useChartCommon(
  props: ChartBaseProps & Pick<ChartDefaults, "yTickLabelPosition">,
) {
  // Style and tooltip props, falling back to `provideChartDefaults`.
  const chartDefaults = useChartDefaults(props);
  // Accessible name for the chart; falls back to the visible title.
  const chartAriaLabel = computed(() => props.ariaLabel ?? props.title);
  // Expose the <svg> as a single labeled image so screen readers announce
  // the name instead of wandering through the individual marks. The
  // menu/download controls live outside the <svg>, so they stay reachable.
  // An explicit `role` prop always wins.
  const chartRole = computed(
    () => props.role ?? (chartAriaLabel.value ? "img" : undefined),
  );

  /** Resolved style for the x/y axis labels. */
  const axisLabelResolved = computed(() =>
    resolveLabelStyle(chartDefaults.axisLabelStyle.value, {
      fontSize: AXIS_LABEL_FONT_SIZE,
    }),
  );
  /** Resolved style for the axis tick labels. */
  const tickLabelResolved = computed(() =>
    resolveLabelStyle(chartDefaults.tickLabelStyle.value, {
      fontSize: TICK_LABEL_FONT_SIZE,
      fillOpacity: TICK_LABEL_OPACITY,
    }),
  );
  /** Resolved style for inline legend item labels. */
  const legendResolved = computed(() =>
    resolveLabelStyle(chartDefaults.legendStyle.value, {
      fontSize: LEGEND_FONT_SIZE,
    }),
  );

  // The svg is one labeled image, so its subtitle and note reach screen
  // readers as its description.
  const subtitleId = useId();
  const noteId = useId();
  /** `aria-describedby` for the svg, given the subtitle and note it draws. */
  function describedBy(
    subtitle: string | undefined,
    note: string | undefined,
  ): string | undefined {
    const ids: string[] = [];
    if (subtitle) ids.push(subtitleId);
    if (note) ids.push(noteId);
    return ids.length > 0 ? ids.join(" ") : undefined;
  }

  const hasTooltipSlot = computed(
    () => !!props.tooltipData || !!chartDefaults.tooltipTrigger.value,
  );

  return {
    chartAriaLabel,
    chartRole,
    axisLabelResolved,
    tickLabelResolved,
    legendResolved,
    hasTooltipSlot,
    chartTitleStyle: chartDefaults.titleStyle,
    chartSubtitleStyle: chartDefaults.subtitleStyle,
    chartNoteStyle: chartDefaults.noteStyle,
    subtitleId,
    noteId,
    describedBy,
    chartTooltipTrigger: chartDefaults.tooltipTrigger,
    chartYTickLabelPosition: chartDefaults.yTickLabelPosition,
  };
}
