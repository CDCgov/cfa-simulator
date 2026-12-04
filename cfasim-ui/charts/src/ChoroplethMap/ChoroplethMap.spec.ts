import { test, expect, type Page } from "@playwright/test";
import { scrollIntoSettledView } from "../_shared/e2e.testUtils.js";

async function mapAt(page: Page, testId: string) {
  const selector = `[data-testid="${testId}"]`;
  await page.waitForFunction(
    (sel) => {
      if (document.querySelector(sel)) return true;
      window.scrollBy(0, window.innerHeight);
      return false;
    },
    selector,
    { polling: 100 },
  );
  const map = page.locator(selector);
  await scrollIntoSettledView(map);
  return map;
}

test("canvas renderer paints and hit-tests the custom geography", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/choropleth-map#custom-geography-regions");
  const map = await mapAt(page, "world-map");
  // Anchor the pointer on a country while it is still a DOM path.
  const brazil = map.locator('path[data-feat-id="076"]');
  const box = (await brazil.boundingBox())!;
  await page.locator('[data-testid="world-renderer"]').selectOption("canvas");
  await expect(map.locator("canvas.choropleth-canvas")).toBeVisible();
  await expect(map.locator("path.state-path")).toHaveCount(0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const tooltip = page.locator(".chart-tooltip-content", { hasText: "Brazil" });
  await expect(tooltip).toBeVisible();

  const painted = await map
    .locator("canvas.choropleth-canvas")
    .evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const context = canvas.getContext("2d")!;
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 3; i < data.length; i += 4 * 97) if (data[i] > 0) count++;
      return count;
    });
  expect(painted).toBeGreaterThan(0);
});

test("features are one keyboard stop with tooltips, and Escape dismisses", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/choropleth-map#tooltips");
  const map = await mapAt(page, "tooltip-map");
  const tooltip = page.locator(".chart-tooltip-content", {
    hasText: /Alabama|Alaska/,
  });
  await expect(map.locator('path.state-path[tabindex="0"]')).toHaveCount(1);

  const alabama = map.locator('path[data-feat-id="01"]');
  await alabama.focus();
  await expect(alabama).toBeFocused();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText("Alabama");

  // The highlight re-inserts the path; focus has to survive it.
  await page.keyboard.press("ArrowRight");
  const alaska = map.locator('path[data-feat-id="02"]');
  await expect(alaska).toBeFocused();
  await expect(tooltip).toContainText("Alaska");
  expect(await alaska.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    "solid",
  );

  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await expect(alaska).toBeFocused();

  // Hover tooltips answer to Escape too.
  const texas = map.locator('path[data-feat-id="48"]');
  const box = (await texas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const hoverTip = page.locator(".chart-tooltip-content", { hasText: "Texas" });
  await expect(hoverTip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hoverTip).toBeHidden();
});

test.describe("forced colors", () => {
  test.use({ forcedColors: "active" });

  test("the map still draws", async ({ page }) => {
    await page.goto("./cfasim-ui/charts/choropleth-map#tooltips");
    const map = await mapAt(page, "tooltip-map");
    await expect(map.locator('path[data-feat-id="06"]')).toBeVisible();
    await expect(map).not.toHaveClass(/is-geometry-pending/);
  });
});
