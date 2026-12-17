import { describe, it, expect } from "vitest";
import {
  useChartPadding,
  INLINE_LEGEND_ROW_HEIGHT,
  type ChartPaddingOptions,
} from "./useChartPadding.js";

function layout(opts: Partial<ChartPaddingOptions> = {}) {
  return useChartPadding({
    title: () => undefined,
    xLabel: () => undefined,
    yLabel: () => undefined,
    inlineLegendLabels: () => ["Cases", "Deaths"],
    width: () => 400,
    height: () => 200,
    ...opts,
  });
}

describe("useChartPadding", () => {
  it("reserves top or bottom legend height including legendExtraHeight and extraPadding", () => {
    const top = layout({ legendExtraHeight: () => 12 });
    expect(top.padding.value.top).toBe(10 + INLINE_LEGEND_ROW_HEIGHT + 12);
    expect(top.footerHeight.value).toBe(0);

    const noLegend = layout({
      inlineLegendLabels: () => [],
      legendExtraHeight: () => 12,
    });
    expect(noLegend.padding.value.top).toBe(10);

    const bottom = layout({
      legendPosition: () => "bottom",
      legendExtraHeight: () => 12,
      extraPadding: () => ({ bottom: 8 }),
      extraBelowHeight: () => 40,
    });
    expect(bottom.footerHeight.value).toBe(INLINE_LEGEND_ROW_HEIGHT + 12);
    expect(bottom.padding.value.bottom).toBe(
      30 + INLINE_LEGEND_ROW_HEIGHT + 12 + 8,
    );
    expect(bottom.legendY.value).toBe(
      240 - INLINE_LEGEND_ROW_HEIGHT - 12 + INLINE_LEGEND_ROW_HEIGHT / 2,
    );
  });

  it("makes room for a wrapped subtitle above and a note below", () => {
    const chart = layout({
      inlineLegendLabels: () => ["Cases"],
      legendPosition: () => "bottom",
      title: () => "Title",
      // Wider than the 340px plot at the estimated 7.2px a character.
      subtitle: () => "word ".repeat(12).trim(),
      subtitleStyle: () => ({ fontSize: undefined }),
      note: () => "Source: one\nSecond line",
    });
    expect(chart.subtitleLines.value).toHaveLength(2);
    // An 18px title line, a 2px gap, two 16px subtitle lines, an 8px gap.
    expect(chart.padding.value.top).toBe(18 + 2 + 2 * 16 + 8);
    // Two 14px note lines under an 8px gap, beneath the legend row.
    const noteHeight = 8 + 2 * 14;
    expect(chart.footerHeight.value).toBe(
      INLINE_LEGEND_ROW_HEIGHT + noteHeight,
    );
    expect(chart.padding.value.bottom).toBe(
      30 + INLINE_LEGEND_ROW_HEIGHT + noteHeight,
    );
    expect(chart.legendY.value).toBe(
      200 - noteHeight - INLINE_LEGEND_ROW_HEIGHT / 2,
    );

    const subtitleOnly = layout({
      inlineLegendLabels: () => [],
      subtitle: () => "Alone",
    });
    expect(subtitleOnly.padding.value.top).toBe(16 + 8);

    // A scrolling plot wraps and aligns its text within the width in view.
    const scrolling = layout({
      inlineLegendLabels: () => [],
      width: () => 800,
      viewportWidth: () => 400,
    });
    expect(scrolling.textBounds.value).toMatchObject({
      left: 50,
      right: 390,
      width: 340,
    });
  });

  it("lays out grid and fixed-column legends and wraps rows within width", () => {
    const labels = ["A", "Quite a long label", "B", "C", "D"];
    const grid = layout({
      inlineLegendLabels: () => labels,
      legendLayout: () => "grid",
      width: () => 400,
    });
    expect(grid.inlineLegendLayout.value.positions.map((p) => p.x)).toEqual([
      0, 160, 0, 160, 0,
    ]);
    expect(grid.inlineLegendLayout.value.rowCount).toBe(3);

    const fixed = layout({
      inlineLegendLabels: () => labels,
      legendLayout: () => ({ columns: 4 }),
    });
    expect(fixed.inlineLegendLayout.value.rowCount).toBe(2);

    const narrow = layout({
      inlineLegendLabels: () => labels,
      legendLayout: () => "grid",
      width: () => 100,
    });
    expect(narrow.inlineLegendLayout.value.rowCount).toBe(5);
  });
});
