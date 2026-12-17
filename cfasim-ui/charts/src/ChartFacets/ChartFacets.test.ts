import { describe, it, expect } from "vitest";
import { h, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import ChartFacets from "./ChartFacets.vue";
import LineChart, { type LineChartProps } from "../LineChart/LineChart.vue";

async function mountFacets(
  panels: Partial<LineChartProps>[],
  props: { columns?: number; sharedX?: boolean; sharedY?: boolean } = {},
) {
  const wrapper = mount(ChartFacets, {
    props: { facets: panels, ...props },
    slots: {
      default: ({ facet }: { facet: unknown }) =>
        h(LineChart, {
          width: 200,
          height: 200,
          menu: false,
          ...(facet as Partial<LineChartProps>),
        }),
    },
  });
  await nextTick();
  const tickLabels = (axis: "x" | "y") =>
    wrapper
      .findAllComponents(LineChart)
      .map((chart) =>
        chart.findAll(`[data-testid="${axis}-tick"]`).map((t) => t.text()),
      );
  /** Pixel y of a panel's only grid line, for a chart with one y tick. */
  const gridLineY = () =>
    wrapper
      .findAll('[data-testid="grid-line"]')
      .map((line) => Number(line.attributes("y1")));
  return { wrapper, tickLabels, gridLineY };
}

describe("ChartFacets", () => {
  it("draws every panel on the combined ranges, labeling y once per row", async () => {
    const { wrapper, tickLabels, gridLineY } = await mountFacets(
      [
        { data: [0, 10], yTicks: [0, 100], xTicks: [0, 3] },
        // A title moves this plot down unless the panels are lined up.
        { data: [5, 100, 7, 8], yTicks: [0, 100], xTicks: [0, 3], title: "B" },
        { data: [], yTicks: [0, 100], xTicks: [0, 3] },
      ].map((panel) => ({ ...panel, yGrid: true })),
      { columns: 2 },
    );
    expect(tickLabels("x")).toEqual([
      ["0", "3"],
      ["0", "3"],
      ["0", "3"],
    ]);
    expect(tickLabels("y")).toEqual([["0", "100"], [], ["0", "100"]]);
    const [zero, hundred] = gridLineY();
    expect(gridLineY()).toEqual([zero, hundred, zero, hundred, zero, hundred]);

    await wrapper.setProps({ sharedY: false, sharedX: false });
    expect(tickLabels("y")).toEqual([["0"], ["100"], ["0"]]);
    expect(tickLabels("x")).toEqual([["0"], ["0", "3"], []]);
  });

  it("refits every panel when one hides a series or leaves", async () => {
    const small = { data: [0, 10], yTicks: [0, 10, 50] };
    const big = { series: [{ y: [0, 5] }, { y: [0, 50], legend: "Big" }] };
    const { wrapper, tickLabels } = await mountFacets([small, big]);
    const firstPanelTicks = async (facets: Partial<LineChartProps>[]) => {
      await wrapper.setProps({ facets });
      return tickLabels("y")[0];
    };
    expect(tickLabels("y")[0]).toEqual(["0", "10", "50"]);
    expect(
      await firstPanelTicks([small, { ...big, hiddenSeries: ["Big"] }]),
    ).toEqual(["0", "10"]);
    expect(await firstPanelTicks([small, big])).toEqual(["0", "10", "50"]);
    expect(await firstPanelTicks([small])).toEqual(["0", "10"]);
  });

  it("shares x in displayed units, and a date axis with an empty panel", async () => {
    const offsets = await mountFacets([
      { data: [1, 2, 3], xMin: 10, xTicks: [10, 12, 21] },
      { data: [1, 2], xMin: 20, xTicks: [10, 12, 21] },
    ]);
    expect(offsets.tickLabels("x")).toEqual([
      ["10", "12", "21"],
      ["10", "12", "21"],
    ]);

    const dates = await mountFacets(
      [{ x: ["2026-01-01", "2026-03-01"], y: [1, 2] }, { data: [] }],
      { columns: 1 },
    );
    const [filled, empty] = dates.tickLabels("x");
    expect(filled.length).toBeGreaterThan(0);
    expect(empty).toEqual(filled);
  });
});
