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

test("the group expands to fill the window and saves as one image of the size set there", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/chart-facets");
  const facets = page.getByTestId("facets-shared");
  await scrollIntoSettledView(facets);
  await facets.hover();
  await facets.getByRole("button", { name: "Chart options" }).click();
  await page.getByRole("menuitem", { name: "Fullscreen" }).click();

  const dialog = page.getByRole("dialog", { name: "Expanded charts" });
  // Expanded and measured, so typing a size is not overwritten by the fit.
  await expect(dialog.getByLabel("Width in pixels")).toHaveValue("1216");
  for (const [label, size] of [
    ["Width in pixels", "900"],
    ["Height in pixels", "400"],
  ]) {
    await dialog.getByLabel(label).fill(size);
    await dialog.getByLabel(label).press("Enter");
  }
  const frame = dialog.locator(".chart-facets-frame");
  await expect(frame).toHaveCSS("width", "900px");
  await expect(frame).toHaveCSS("height", "400px");

  await dialog.getByRole("button", { name: "Chart options" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Save SVG" }).click(),
  ]);
  let svg = "";
  for await (const chunk of await download.createReadStream()) svg += chunk;
  expect(svg).toContain('viewBox="0 0 900 400"');
  // The title, the legend, four panels and the note, with no button icons.
  expect(svg.match(/<svg/g)).toHaveLength(1 + 7);

  // Escape closes a tooltip first, and only then the group.
  await dialog.getByTestId("chart-overlay").first().hover();
  await expect(dialog.locator(".chart-tooltip-content")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog.locator(".chart-tooltip-content")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("controls stay usable in an expanded group, and out of its image", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/chart-facets");
  const facets = page.getByTestId("facets-toggle");
  await scrollIntoSettledView(facets);
  await facets.hover();
  await facets.getByRole("button", { name: "Chart options" }).click();
  await page.getByRole("menuitem", { name: "Fullscreen" }).click();

  const dialog = page.getByRole("dialog", { name: "Expanded charts" });
  const panels = dialog.locator(".line-chart-wrapper");
  const facetCount = await panels.count();
  expect(facetCount).toBeGreaterThan(1);
  const overlay = dialog.getByText("Overlay", { exact: true });
  await overlay.focus();
  await page.keyboard.press("Enter");
  await expect(panels).toHaveCount(1);
  await expect(overlay).toBeFocused();

  await dialog.getByRole("button", { name: "Chart options" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Save SVG" }).click(),
  ]);
  let svg = "";
  for await (const chunk of await download.createReadStream()) svg += chunk;
  expect(svg).toContain("Weekly cases by region");
  expect(svg).not.toContain("Overlay");
});
