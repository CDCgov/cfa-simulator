import { test, expect } from "@playwright/test";
import { scrollIntoSettledView } from "../_shared/e2e.testUtils.js";

test("Expand is a modal dialog that fills the viewport, even under a transformed ancestor", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  const wrapper = page.locator(".line-chart-wrapper").first();
  await expect(wrapper).toBeVisible();

  await wrapper.evaluate((element) => {
    const trap = element.closest(".demo-preview") ?? element.parentElement;
    if (trap instanceof HTMLElement) trap.style.transform = "translateZ(0)";
  });

  // From the keyboard, so focus has somewhere to be kept.
  const trigger = wrapper.getByRole("button", { name: "Chart options" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Fullscreen" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");

  const expanded = page.locator(".line-chart-wrapper.is-fullscreen");
  await expect(expanded).toBeVisible();
  // In the top layer, beside where the chart was: the trap's transform
  // does not hold it, and the page behind is inert.
  expect(
    await expanded.evaluate((element) => {
      const dialog = element.closest("dialog");
      return dialog !== null && dialog.matches(":modal");
    }),
  ).toBe(true);
  const box = (await expanded.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(Math.round(box.width)).toBe(viewport.width);
  expect(Math.round(box.height)).toBe(viewport.height);

  // Focus moved in with the trigger, and Tab cannot leave the dialog for
  // the page.
  const expandedTrigger = expanded.getByRole("button", {
    name: "Chart options",
  });
  await expect(expandedTrigger).toBeFocused();
  for (let press = 0; press < 12; press++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => {
        const active = document.activeElement;
        return active === document.body || active?.closest("dialog") !== null;
      }),
    ).toBe(true);
  }

  // The menu opens above the dialog, and its Escape leaves the chart
  // expanded.
  await expandedTrigger.click();
  const save = page.getByRole("menuitem", { name: "Save PNG" });
  await expect(save).toBeVisible();
  await save.hover();
  await page.keyboard.press("Escape");
  await expect(save).toHaveCount(0);
  await expect(expanded).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(expanded).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // A second round trip, through a new dialog.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(expanded).toBeVisible();
  await expanded.getByRole("button", { name: "Collapse" }).click();
  await expect(expanded).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("without the Popover API the menu hangs under its trigger, expanded or not", async ({
  page,
}) => {
  await page.addInitScript(() => {
    delete (HTMLElement.prototype as { showPopover?: unknown }).showPopover;
  });
  await page.goto("./cfasim-ui/charts/line-chart");
  const wrapper = page.locator(".line-chart-wrapper").first();
  const trigger = wrapper.getByRole("button", { name: "Chart options" });
  const save = page.getByRole("menuitem", { name: "Save PNG" });

  async function expectMenuUnderTrigger() {
    await expect(save).toBeInViewport({ ratio: 1 });
    const menu = (await page.getByRole("menu").boundingBox())!;
    const button = (await trigger.boundingBox())!;
    expect(menu.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(Math.round(menu.x + menu.width)).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
  }

  await trigger.focus();
  await page.keyboard.press("Enter");
  await expectMenuUnderTrigger();
  // Expanded, the toolbar is transformed, which fixed coordinates would
  // be measured from.
  await page.getByRole("menuitem", { name: "Fullscreen" }).click();
  await expect(page.locator(".line-chart-wrapper.is-fullscreen")).toBeVisible();
  await trigger.click();
  await expectMenuUnderTrigger();
});

test("an expanded chart draws and exports at the size set in its toolbar", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  const wrapper = page.locator(".line-chart-wrapper").first();
  const expanded = page.locator(".line-chart-wrapper.is-fullscreen");
  const plot = expanded.locator("> svg");
  const widthField = page.getByLabel("Width in pixels");
  const heightField = page.getByLabel("Height in pixels");
  const expand = async () => {
    await wrapper.getByRole("button", { name: "Chart options" }).click();
    await page.getByRole("menuitem", { name: "Fullscreen" }).click();
    await expect(expanded).toBeVisible();
  };

  await expand();
  // Taller than the viewport: the chart keeps its size and scrolls.
  const height = page.viewportSize()!.height + 200;
  await widthField.fill("640");
  await widthField.press("Enter");
  await heightField.fill(String(height));
  await heightField.press("Enter");
  await expect
    .poll(async () => (await plot.boundingBox())!)
    .toMatchObject({ width: 640, height });

  await expanded.evaluate((element) => element.scrollTo(0, 150));
  await expect(
    expanded.getByRole("button", { name: "Collapse" }),
  ).toBeInViewport();

  await expanded.getByRole("button", { name: "Chart options" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Save SVG" }).click(),
  ]);
  let xml = "";
  for await (const chunk of await download.createReadStream()) xml += chunk;
  expect(xml).toMatch(new RegExp(`^<svg[^>]* width="640" height="${height}"`));

  // The size is remembered for the next chart expanded.
  await page.reload();
  await expand();
  await expect(widthField).toHaveValue("640");
  await expect(plot).toHaveAttribute("height", String(height));

  await page.getByRole("button", { name: "Fit window" }).click();
  await expect(plot).not.toHaveAttribute("width", "640");
});

test("the tooltip stays up over a marker's line", async ({ page }) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  const hit = page.locator('[data-testid="marker-hit"]').first();
  await expect(hit).toBeAttached();
  await scrollIntoSettledView(hit);
  const box = (await hit.boundingBox())!;
  const chart = page
    .locator(".line-chart-wrapper")
    .filter({ has: page.locator('[data-testid="marker-hit"]') })
    .first();
  const tooltip = chart.locator(".chart-tooltip-content");
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.75;

  await page.mouse.move(x - 40, y);
  await page.mouse.move(x - 30, y);
  await expect(tooltip).toBeVisible();

  await page.mouse.move(x, y);
  expect(
    await page.evaluate(
      ([pointX, pointY]) =>
        document.elementFromPoint(pointX, pointY)?.getAttribute("data-testid"),
      [x, y],
    ),
  ).toBe("marker-hit");
  await expect(tooltip).toBeVisible();

  await page.mouse.move(x, box.y + box.height + 60);
  await expect(tooltip).toBeHidden();
});

test("markers drag along the x-axis and update the bound model", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  const readout = page.locator(".marker-demo-readout");
  await expect(readout).toContainText("Isolation: day 12.0");

  const hit = page.locator('[data-testid="marker-hit"]').first();
  await expect(hit).toBeAttached();
  await scrollIntoSettledView(hit);
  const box = (await hit.boundingBox())!;
  const startX = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(startX, y);
  await page.mouse.down();
  await page.mouse.move(startX + 80, y, { steps: 5 });
  await page.mouse.up();

  await expect(readout).not.toContainText("Isolation: day 12.0");
  const movedBox = (await page
    .locator('[data-testid="marker-line"]')
    .first()
    .boundingBox())!;
  expect(movedBox.x).toBeGreaterThan(startX + 60);

  // A press just under a label grabs its marker, not the plot beneath.
  await expect(readout).toContainText("Recovery: day 32.0");
  const label = (await page
    .locator('[data-testid="marker-label"]')
    .nth(1)
    .boundingBox())!;
  const labelX = label.x + label.width / 2;
  const underLabel = label.y + label.height + 3;
  await page.mouse.move(labelX, underLabel);
  await page.mouse.down();
  await page.mouse.move(labelX - 40, underLabel, { steps: 5 });
  await page.mouse.up();
  await expect(readout).not.toContainText("Recovery: day 32.0");
});

test("drag zooms the x-range and the reset button restores it", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  const chart = page.locator('[data-testid="zoom-line-chart"]');
  await scrollIntoSettledView(chart);
  const overlay = chart.locator('[data-testid="chart-overlay"]');
  const ticks = chart.locator('[data-testid="x-tick"]');
  const fullTicks = await ticks.allTextContents();
  const reset = chart.getByRole("button", { name: "Reset zoom" });
  await expect(reset).toHaveCount(0);

  const box = (await overlay.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.25, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 5 });
  await expect(chart.locator('[data-testid="zoom-brush"]')).toBeVisible();
  await expect(chart.locator(".chart-tooltip-content")).toHaveCount(0);
  await page.mouse.up();

  await expect(chart.locator('[data-testid="zoom-brush"]')).toHaveCount(0);
  await expect(reset).toBeVisible();
  const zoomed = (await ticks.allTextContents()).map(Number);
  expect(Math.min(...zoomed)).toBeGreaterThanOrEqual(29);
  expect(Math.max(...zoomed)).toBeLessThanOrEqual(60);
  expect(await page.evaluate(() => getSelection()?.toString() ?? "")).toBe("");

  await reset.click();
  await expect(reset).toHaveCount(0);
  expect(await ticks.allTextContents()).toEqual(fullTicks);
});

test("Save SVG resolves theme colors to what the page shows", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  const wrapper = page.locator(".line-chart-wrapper").first();
  await expect(wrapper).toBeVisible();
  await wrapper.evaluate((element) => {
    const svg = element.querySelector(":scope > svg")!;
    for (const [id, fill] of [
      ["alias", "var(--color-bg)"],
      ["direct", "light-dark(#ffffff, #000000)"],
    ]) {
      const rect = document.createElementNS(svg.namespaceURI, "rect");
      rect.id = `export-${id}`;
      rect.setAttribute("fill", fill);
      svg.appendChild(rect);
    }
  });

  await wrapper.getByRole("button", { name: "Chart options" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Save SVG" }).click(),
  ]);
  const stream = await download.createReadStream();
  let xml = "";
  for await (const chunk of stream) xml += chunk;

  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  expect(xml).toMatch(/id="export-alias" fill="rgb\(26, 26, 26\)"/);
  expect(xml).toMatch(/id="export-direct" fill="rgb\(0, 0, 0\)"/);
  expect(xml).not.toMatch(/(fill|stroke)="[^"]*(var|light-dark)\(/);
});

test("the tooltip follows the keyboard and reads out as the slider's value", async ({
  page,
}) => {
  await page.goto(
    "./cfasim-ui/charts/line-chart#telling-series-apart-without-color-dash-dotshape",
  );
  const chart = page.locator('[data-testid="line-encodings"]');
  await expect(chart).toBeAttached();
  await scrollIntoSettledView(chart);
  const overlay = chart.locator('[data-testid="chart-overlay"]');
  const tooltip = chart.locator(".chart-tooltip-content");

  // Focus shows the first point; each arrow moves on by one.
  await overlay.focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(overlay).toHaveAttribute("aria-valuenow", "1");
  await expect(overlay).toHaveAttribute("aria-valuetext", /Baseline, 6/);
  await expect(overlay).toBeFocused();

  // The tooltip sits beside the point it describes.
  const overlayBox = (await overlay.boundingBox())!;
  const tipBox = (await tooltip.boundingBox())!;
  expect(tipBox.x).toBeGreaterThan(overlayBox.x);
  expect(tipBox.x).toBeLessThan(overlayBox.x + overlayBox.width);

  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await page.keyboard.press("End");
  await expect(tooltip).toBeVisible();
  await expect(overlay).toHaveAttribute("aria-valuenow", "6");
  await page.keyboard.press("Tab");
  await expect(tooltip).toBeHidden();
});

test("the note wraps to the plot width as the chart narrows", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/line-chart#subtitle-and-note");
  const chart = page.getByTestId("subtitle-note-chart");
  await expect(chart).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const noteLines = chart.getByTestId("chart-note").locator("tspan");
  const wideLineCount = await noteLines.count();

  await chart.evaluate((element) => {
    element.parentElement!.style.width = "320px";
  });
  await expect.poll(() => noteLines.count()).toBeGreaterThan(wideLineCount);
  // Wrapped as measured in the chart's font: every line ends inside the
  // svg, and the last one sits above its bottom edge.
  const overflow = await chart.getByTestId("chart-note").evaluate((note) => {
    const svg = note.closest("svg")!.getBoundingClientRect();
    const box = note.getBoundingClientRect();
    return { right: box.right - svg.right, bottom: box.bottom - svg.bottom };
  });
  expect(overflow.right).toBeLessThanOrEqual(0);
  expect(overflow.bottom).toBeLessThanOrEqual(0);
});
