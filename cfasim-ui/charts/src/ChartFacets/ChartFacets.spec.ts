import { test, expect, type Locator } from "@playwright/test";
import { scrollIntoSettledView } from "../_shared/e2e.testUtils.js";

/** Each panel's plot, measured between its first and last x tick labels. */
function plots(facets: Locator) {
  return facets.locator(".line-chart-wrapper").evaluateAll((charts) =>
    charts.map((chart) => {
      const xTicks = [...chart.querySelectorAll('[data-testid="x-tick"]')].map(
        (tick) => tick.getBoundingClientRect(),
      );
      return {
        top: Math.round(chart.getBoundingClientRect().top),
        width: xTicks[xTicks.length - 1].right - xTicks[0].left,
        yTicks: chart.querySelectorAll('[data-testid="y-tick"]').length,
      };
    }),
  );
}

test("panels wrap with the container, keeping plots equally wide and y labels on the first of each row", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/chart-facets");
  const facets = page.getByTestId("facets-shared");
  await scrollIntoSettledView(facets);

  for (const { width, columns } of [
    { width: 620, columns: 4 },
    { width: 320, columns: 2 },
  ]) {
    await facets.evaluate(
      (element, px) => (element.style.width = `${px}px`),
      width,
    );
    await expect
      .poll(async () => new Set((await plots(facets)).map((p) => p.top)).size)
      .toBe(4 / columns);
    const measured = await plots(facets);
    const widths = measured.map((plot) => plot.width);
    // Axis ends are snapped to whole pixels.
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
    expect(measured.map((plot) => plot.yTicks > 0)).toEqual(
      measured.map((_, i) => i % columns === 0),
    );
  }
});
