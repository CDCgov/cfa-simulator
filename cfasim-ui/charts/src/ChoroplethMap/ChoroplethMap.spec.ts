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

test("canvas renderer draws hatch lines inside flagged features only", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/choropleth-map#hatched-fills-hatch");
  const map = await mapAt(page, "hatch-map");
  // Texas is flagged and Florida is not; both are in the darkest stop.
  const centerOf = async (featId: string) => {
    const box = (await map
      .locator(`path[data-feat-id="${featId}"]`)
      .boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const texas = await centerOf("48");
  const florida = await centerOf("12");
  await page.locator('[data-testid="hatch-renderer"]').selectOption("canvas");
  const canvas = map.locator("canvas.choropleth-canvas");
  await expect(canvas).toBeVisible();

  const colorsAround = (point: { x: number; y: number }) =>
    canvas.evaluate((element, { x, y }) => {
      const target = element as HTMLCanvasElement;
      const rect = target.getBoundingClientRect();
      const scale = target.width / rect.width;
      const size = Math.round(12 * scale);
      const { data } = target
        .getContext("2d")!
        .getImageData(
          Math.round((x - rect.left) * scale - size / 2),
          Math.round((y - rect.top) * scale - size / 2),
          size,
          size,
        );
      const colors = new Set<string>();
      for (let i = 0; i < data.length; i += 4) {
        colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      }
      return colors.size;
    }, point);
  await expect.poll(() => colorsAround(texas)).toBeGreaterThan(1);
  expect(await colorsAround(florida)).toBe(1);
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

async function savedSvg(page: Page, map: ReturnType<Page["locator"]>) {
  await map.getByRole("button", { name: "Chart options" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Save SVG" }).click(),
  ]);
  let xml = "";
  for await (const chunk of await download.createReadStream()) xml += chunk;
  return xml;
}

test("a saved image carries the labels, title, legend and note the page draws around the map", async ({
  page,
}) => {
  await page.goto(
    "./cfasim-ui/charts/choropleth-map#state-labels-state-labels",
  );
  const labeled = await mapAt(page, "state-labels-map");
  await expect(
    labeled.locator(".choropleth-state-label").first(),
  ).toBeVisible();
  const labeledXml = await savedSvg(page, labeled);
  // The labels come from an overlay svg, with the styles its stylesheet
  // gave them; their pointer targets stay behind.
  expect(labeledXml).toMatch(
    /<text[^>]*style="[^"]*fill:[^"]*"[^>]*>TX<\/text>/,
  );
  expect(labeledXml).not.toContain("choropleth-state-label-hit");
  expect(labeledXml).toContain(">State abbreviations: inside where they fit");
  // Sized for the map and the header above it.
  const box = (await labeled.locator("> svg").first().boundingBox())!;
  const height = Number(/^<svg[^>]* height="([\d.]+)"/.exec(labeledXml)![1]);
  expect(height).toBeGreaterThan(box.height);

  // A title that wraps on the page is drawn as the lines it wrapped into.
  await labeled.evaluate((element) => (element.style.width = "300px"));
  await expect
    .poll(async () => (await labeled.boundingBox())!.width)
    .toBeLessThan(301);
  const titleLines = Array.from(
    (await savedSvg(page, labeled)).matchAll(/<text[^>]*>([^<]{3,})<\/text>/g),
    (match) => match[1],
  );
  expect(titleLines.length).toBeGreaterThan(1);
  expect(titleLines.join(" ")).toBe(
    "State abbreviations: inside where they fit, callouts elsewhere",
  );

  await page.goto("./cfasim-ui/charts/choropleth-map#tooltips");
  const scaled = await mapAt(page, "tooltip-map");
  const scaledXml = await savedSvg(page, scaled);
  expect(scaledXml).toContain("<linearGradient");
  expect(scaledXml).toContain(">US population (2020)</text>");
  // The ticks are dimmed by their container, not by their own element.
  expect(scaledXml).toMatch(/<text[^>]* opacity="0\.7"[^>]*>[\d.]+M<\/text>/);

  // The subtitle comes with the header, and the note is drawn under the map.
  await page.goto("./cfasim-ui/charts/choropleth-map#subtitle-and-note");
  const noted = await mapAt(page, "subtitle-note-map");
  const notedXml = await savedSvg(page, noted);
  expect(notedXml).toContain(">Reported in the last 7 days</text>");
  const noteY = /<text[^>]* y="([\d.]+)"[^>]*>Source: simulated data/.exec(
    notedXml,
  )![1];
  const mapBox = (await noted.locator("> svg").first().boundingBox())!;
  expect(Number(noteY)).toBeGreaterThan(mapBox.height);
});

test('a title, subtitle, legend and note set to "expanded" show only in the expanded map and its exports', async ({
  page,
}) => {
  await page.goto(
    "./cfasim-ui/charts/choropleth-map#title-and-legend-only-where-the-map-stands-alone",
  );
  const map = await mapAt(page, "expanded-title-map");
  const header = map.locator(".choropleth-header");
  const note = map.locator(".choropleth-note");
  await expect(map.locator("path.state-path").first()).toBeVisible();
  await expect(header).toHaveCount(0);
  await expect(note).toHaveCount(0);
  // Where the svg sits in the map's box, whatever the page has scrolled to.
  const layout = () =>
    map.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const svg = element
        .querySelector(":scope > svg")!
        .getBoundingClientRect();
      return { top: svg.top - box.top, svg: svg.height, map: box.height };
    });
  const before = await layout();

  const xml = await savedSvg(page, map);
  expect(xml).toContain(">Cases by State</text>");
  // The subtitle goes where the title goes.
  expect(xml).toContain(">Reported in the last 7 days</text>");
  expect(xml).toContain(">Source: simulated data.</text>");
  expect(xml).toContain("<linearGradient");
  // Drawn for the export alone: the page is as it was.
  await expect(header).toHaveCount(0);
  await expect(note).toHaveCount(0);
  expect(await layout()).toEqual(before);

  await map.getByRole("button", { name: "Chart options" }).click();
  await page.getByRole("menuitem", { name: "Fullscreen" }).click();
  await expect(
    page.locator(".choropleth-wrapper.is-fullscreen .choropleth-title"),
  ).toHaveText("Cases by State");
  await page.keyboard.press("Escape");
  await expect(header).toHaveCount(0);
});

test("controls move from the title's line to a row over the map, and stay out of its image", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/choropleth-map#controls");
  const map = await mapAt(page, "map-controls");
  await expect(map.locator("path.state-path").first()).toBeVisible();
  const layout = () =>
    map.evaluate((element) => {
      const box = (selector: string) =>
        element.querySelector(selector)!.getBoundingClientRect();
      const header = box(".choropleth-header");
      const controls = box(".choropleth-controls-content");
      const mapBox = box(":scope > svg");
      return {
        underHeader: controls.top - header.bottom,
        overMap: mapBox.top - controls.bottom,
        imageHeight: header.height + mapBox.height,
      };
    });
  expect((await layout()).underHeader).toBeLessThan(0);

  await map.evaluate((element) => (element.style.width = "320px"));
  await expect
    .poll(async () => (await layout()).underHeader)
    .toBeGreaterThanOrEqual(0);
  const { overMap, imageHeight } = await layout();
  expect(overMap).toBeGreaterThanOrEqual(0);
  const height = /^<svg[^>]* height="([\d.]+)"/m.exec(
    await savedSvg(page, map),
  )![1];
  expect(Number(height)).toBeCloseTo(imageHeight, 0);
});

test("an expanded map is a modal dialog with its tooltip inside", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/choropleth-map#tooltips");
  const map = await mapAt(page, "tooltip-map");
  const trigger = map.getByRole("button", { name: "Chart options" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  const expanded = page.locator(".choropleth-wrapper.is-fullscreen");
  await expect(expanded).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Expanded map" });
  await expect(dialog).toBeVisible();

  // Outside the dialog the tooltip would be inert and painted under it.
  const texas = expanded.locator('path[data-feat-id="48"]');
  const box = (await texas.boundingBox())!;
  const tooltip = dialog.locator(".chart-tooltip-content", {
    hasText: "Texas",
  });
  // Escape closes the tooltip and leaves the dialog, however often: a
  // dialog stops honoring a prevented `cancel` after two in a row.
  for (let round = 0; round < 3; round++) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await expect(expanded).toBeVisible();
    await page.mouse.move(5, 300);
  }
  await page.keyboard.press("Escape");
  await expect(expanded).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("points hit-test under the pointer, match the legend's sizes, and hold their size through a zoom", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/charts/choropleth-map#points-points");
  const map = await mapAt(page, "points-demo");
  const site = map.locator('.choropleth-point[aria-label^="Minneapolis"]');
  const note = map.locator(".choropleth-annotations text");
  const before = (await site.boundingBox())!;

  // The overlay takes no pointer events: the hover is a hit test.
  await page.mouse.move(
    before.x + before.width / 2,
    before.y + before.height / 2,
  );
  await expect(
    page.locator(".chart-tooltip-content", { hasText: "Minneapolis: 200" }),
  ).toBeVisible();

  // Area-proportional: a point of 200 against the legend's ring for 500.
  const ring = (await map
    .locator(".choropleth-legend-size")
    .first()
    .boundingBox())!;
  expect((before.width / ring.width) ** 2).toBeCloseTo(0.4, 1);

  const noteOffset = async () => {
    const text = (await note.boundingBox())!;
    const anchor = (await site.boundingBox())!;
    return text.x - anchor.x;
  };
  const offsetBefore = await noteOffset();
  await map.getByRole("button", { name: "Zoom in" }).click();
  await expect
    .poll(async () => Math.abs((await site.boundingBox())!.x - before.x))
    .toBeGreaterThan(20);
  // Zoomed, the circle is the same size and the note is still at its anchor.
  expect((await site.boundingBox())!.width).toBeCloseTo(before.width, 0);
  // Within a pixel: the browser snaps the text and the circle separately.
  await expect
    .poll(async () => Math.abs((await noteOffset()) - offsetBefore))
    .toBeLessThan(1.5);

  // Expanded, the legend's dots keep their size beside their labels.
  await map.getByRole("button", { name: "Chart options" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  const expanded = page.locator(".choropleth-wrapper.is-fullscreen");
  await expect(expanded).toBeVisible();
  const dot = expanded.locator(".choropleth-legend-symbol").first();
  expect((await dot.boundingBox())!.width).toBeLessThan(20);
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
