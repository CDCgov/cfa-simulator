import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import BarChart from "../BarChart/BarChart.vue";
import ChartFacets from "./ChartFacets.vue";
import type { ChartMenuItemKey } from "../_shared/chartProps.js";
import LineChart, { type LineChartProps } from "../LineChart/LineChart.vue";

// The group measures its width, which happy-dom leaves at 0.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
});
afterEach(() => vi.restoreAllMocks());

async function mountFacets(
  panels: Partial<LineChartProps>[],
  props: {
    columns?: number;
    sharedX?: boolean;
    sharedY?: boolean;
    sharedLegend?: boolean;
    title?: string;
    note?: string;
    menuItems?: ChartMenuItemKey[];
  } = {},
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

  it("draws one legend whose toggles reach every panel", async () => {
    const updates: string[][] = [];
    const panel = (values: number[], other: string) => ({
      series: [
        { y: values, legend: "Cases" },
        { y: [0, 1], legend: other },
      ],
      legendToggle: true,
      "onUpdate:hiddenSeries": (hidden: string[]) => updates.push(hidden),
    });
    const { wrapper } = await mountFacets([
      panel([1, 2], "Deaths"),
      panel([3, 4], "Deaths"),
      panel([5, 6], "Tests"),
    ]);
    const buttons = () => wrapper.findAll(".chart-legend-toggle");
    const lineCounts = () =>
      wrapper
        .findAllComponents(LineChart)
        .map((chart) => chart.findAll('[data-testid="line"]').length);
    expect(buttons().map((button) => button.attributes("aria-label"))).toEqual([
      "Cases",
      "Deaths",
      "Tests",
    ]);
    await buttons()[0].trigger("click");
    expect(lineCounts()).toEqual([1, 1, 1]);
    expect(buttons()[0].attributes("aria-pressed")).toBe("false");
    expect(updates).toEqual([["Cases"], ["Cases"], ["Cases"]]);
    await buttons()[0].trigger("click");
    expect(lineCounts()).toEqual([2, 2, 2]);

    await wrapper.setProps({ sharedLegend: false });
    expect(buttons()).toHaveLength(6);
  });

  it("has one menu and one title for the group, and stacks the panels' CSVs", async () => {
    const saved: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      saved.push(blob as Blob);
      return "blob:csv";
    });
    const { wrapper } = await mountFacets(
      [
        {
          title: "Under 5, urban",
          menu: undefined,
          series: [{ y: [1, 2], legend: "Cases" }],
        },
        {
          menu: undefined,
          series: [
            { y: [3], legend: "Deaths" },
            { y: [4], legend: "Cases" },
          ],
        },
      ],
      { title: "By age", note: "Simulated", menuItems: ["csv"] },
    );
    expect(wrapper.find('[role="group"]').attributes("aria-label")).toBe(
      "By age",
    );
    expect(wrapper.find('[data-testid="chart-note"]').text()).toBe("Simulated");
    const menuButtons = wrapper.findAll(".chart-menu-button");
    expect(menuButtons).toHaveLength(1);
    await menuButtons[0].trigger("click");
    expect((await saved[0].text()).split("\n")).toEqual([
      "facet,index,Cases,Deaths",
      '"Under 5, urban",0,1,',
      '"Under 5, urban",1,2,',
      "2,0,4,3",
    ]);
  });

  it("shares horizontal bars' value range, and their category labels only where they match", async () => {
    const mountBars = async (categories: string[][]) => {
      const wrapper = mount(ChartFacets, {
        props: { facets: [10, 40], columns: 2 },
        slots: {
          default: ({ facet, index }: { facet: unknown; index: number }) =>
            h(BarChart, {
              orientation: "horizontal",
              width: 300,
              height: 200,
              y: [facet as number, 5],
              categories: categories[index],
              valueTicks: [0, 40],
            }),
        },
      });
      await nextTick();
      return wrapper.findAllComponents(BarChart).map((chart) => {
        const texts = (id: string) =>
          chart.findAll(`[data-testid="${id}"]`).map((tick) => tick.text());
        return { values: texts("value-tick"), labels: texts("category-tick") };
      });
    };
    const values = ["0", "40"];
    expect(
      await mountBars([
        ["A", "B"],
        ["A", "B"],
      ]),
    ).toEqual([
      { values, labels: ["A", "B"] },
      { values, labels: [] },
    ]);
    expect(
      await mountBars([
        ["A", "B"],
        ["A", "C"],
      ]),
    ).toEqual([
      { values, labels: ["A", "B"] },
      { values, labels: ["A", "C"] },
    ]);
  });

  it("puts bars and lines on one range, with one legend", async () => {
    const wrapper = mount(ChartFacets, {
      props: { facets: ["bar", "line"], columns: 2 },
      slots: {
        default: ({ facet }: { facet: unknown }) =>
          facet === "bar"
            ? h(BarChart, {
                width: 300,
                series: [{ y: [5, 10], legend: "Cases" }],
                valueTicks: [0, 50],
                legendToggle: true,
              })
            : h(LineChart, {
                width: 300,
                series: [{ y: [0, 50], legend: "Cases" }],
              }),
      },
    });
    await nextTick();
    const bar = wrapper.findComponent(BarChart);
    expect(
      bar.findAll('[data-testid="value-tick"]').map((tick) => tick.text()),
    ).toEqual(["0", "50"]);
    const toggles = wrapper.findAll(".chart-legend-toggle");
    expect(toggles).toHaveLength(1);
    await toggles[0].trigger("click");
    expect(wrapper.findAll('[data-testid="bar"]')).toHaveLength(0);
    expect(wrapper.findAll('[data-testid="line"]')).toHaveLength(0);
  });
});
