import { test, expect } from "@playwright/test";
import { scrollIntoSettledView } from "./e2e.testUtils.js";

test("controls share the title's line until it is too narrow, then take a row", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  const chart = page.getByTestId("chart-controls");
  await scrollIntoSettledView(chart);
  const measure = () =>
    chart.evaluate((element) => {
      const box = (selector: string) =>
        element.querySelector(selector)!.getBoundingClientRect();
      const controls = box(".chart-controls-content");
      return {
        belowTitle: controls.top - box('[data-testid="chart-title"]').bottom,
        belowSubtitle:
          controls.top - box('[data-testid="chart-subtitle"]').bottom,
        overPlot: box('[data-testid="y-tick"]').top - controls.bottom,
      };
    });
  expect((await measure()).belowTitle).toBeLessThan(0);

  await chart.evaluate((element) => (element.style.width = "280px"));
  await expect
    .poll(async () => (await measure()).belowSubtitle)
    .toBeGreaterThan(0);
  expect((await measure()).overPlot).toBeGreaterThan(-8);
});

test("bar charts and heatmaps keep room for controls too", async ({ page }) => {
  for (const { path, testId, next } of [
    { path: "bar-chart", testId: "bar-controls", next: "text=2024" },
    { path: "heatmap", testId: "scores-heatmap", next: ".heatmap-cell-button" },
  ]) {
    await page.goto(`./cfasim-ui/charts/${path}`);
    const chart = page.getByTestId(testId);
    await scrollIntoSettledView(chart);
    const controls = (await chart
      .locator(".chart-controls-content")
      .boundingBox())!;
    const title = (await chart.getByTestId("chart-title").boundingBox())!;
    const below = (await chart.locator(next).first().boundingBox())!;
    const center = (box: { y: number; height: number }) =>
      box.y + box.height / 2;
    expect(Math.abs(center(controls) - center(title))).toBeLessThan(4);
    expect(below.y).toBeGreaterThanOrEqual(controls.y + controls.height);
  }
});

test("a select in an expanded chart opens over it, and takes the first Escape", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  const chart = page.getByTestId("chart-controls");
  await scrollIntoSettledView(chart);
  await chart.hover();
  await chart.getByRole("button", { name: "Chart options" }).click();
  await page.getByRole("menuitem", { name: "Fullscreen" }).click();

  const dialog = page.getByRole("dialog", { name: "Expanded chart" });
  const select = dialog.getByRole("combobox", { name: "Region" });
  await select.click();
  await page.getByRole("option", { name: "South" }).click();
  await expect(select).toHaveText("South");

  await select.click();
  await expect(page.getByRole("option", { name: "North" })).toBeVisible();
  // By z-index: an open select takes the pointer off what is around it, so a
  // click reaches its options even from under the chart.
  const layers = await dialog.evaluate((element) =>
    Array.from(element.children, (layer) =>
      Number(getComputedStyle(layer).zIndex),
    ),
  );
  expect(layers).toHaveLength(2);
  expect(layers[1]).toBeGreaterThan(layers[0]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("option", { name: "North" })).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
