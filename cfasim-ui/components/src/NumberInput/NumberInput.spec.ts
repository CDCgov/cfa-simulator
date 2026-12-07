import { test, expect, type Locator, type Page } from "@playwright/test";

async function scrollIntoSettledView(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  await target.page().evaluate(() => document.fonts.ready);
  await target.scrollIntoViewIfNeeded();
}

function field(page: Page, label: string) {
  return page.locator(".demo-preview .cfasim-input-label", { hasText: label });
}

test("segmented bar resolves color-mix() to a real background color", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/number-input");
  const segmented = field(page, "Segments");
  const background = await segmented
    .locator(".slider-segment")
    .last()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background).toMatch(/^(rgba?|color)\(/);
  expect(background).not.toBe("rgba(0, 0, 0, 0)");
});

test("disabled ranges mask the track and block drags and keyboard steps", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/number-input");
  const season = field(page, "Season window");
  const mask = await season
    .locator(".slider-track")
    .evaluate((element) => getComputedStyle(element).maskImage);
  expect(mask).toContain("linear-gradient");

  const thumbs = season.locator(".slider-thumb");
  await thumbs.first().focus();
  await page.keyboard.press("Home");
  await expect(thumbs.first()).toHaveAttribute("aria-valuenow", "20");

  // Stepping down past 60 jumps over the blocked stretch to 40.
  await thumbs.nth(1).focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowLeft");
  await expect(thumbs.nth(1)).toHaveAttribute("aria-valuenow", "60");
  await page.keyboard.press("ArrowLeft");
  await expect(thumbs.nth(1)).toHaveAttribute("aria-valuenow", "40");

  // Dragging into the middle blocked stretch snaps to its near edge.
  const track = season.locator(".slider-track");
  await scrollIntoSettledView(track);
  const box = (await track.boundingBox())!;
  const thumbBox = (await thumbs.nth(1).boundingBox())!;
  await page.mouse.move(
    thumbBox.x + thumbBox.width / 2,
    thumbBox.y + thumbBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.47, box.y + box.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  await expect(thumbs.nth(1)).toHaveAttribute("aria-valuenow", "40");
});

test("crowded handle labels stay inside the field without overlapping", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/number-input#crowded-labels");
  const slider = field(page, "Calibration / forecast period");
  const thumbs = slider.getByRole("slider");
  await expect(thumbs).toHaveCount(4);

  const checkLayout = async () => {
    const { box, labels, centers } = await slider
      .locator(".slider-container")
      .evaluate((element) => ({
        box: element.getBoundingClientRect().toJSON(),
        labels: [...element.querySelectorAll(".slider-current")].map((label) =>
          label.getBoundingClientRect().toJSON(),
        ),
        centers: [...element.querySelectorAll(".slider-thumb")].map((thumb) => {
          const rect = thumb.getBoundingClientRect();
          return rect.left + rect.width / 2;
        }),
      }));
    for (const [i, labelA] of labels.entries()) {
      expect(labelA.left).toBeLessThanOrEqual(centers[i] + 0.5);
      expect(labelA.right).toBeGreaterThanOrEqual(centers[i] - 0.5);
      expect(labelA.left).toBeGreaterThanOrEqual(box.left - 0.5);
      expect(labelA.right).toBeLessThanOrEqual(box.right + 0.5);
      for (const labelB of labels.slice(i + 1)) {
        const apart =
          labelA.right <= labelB.left + 0.5 ||
          labelB.right <= labelA.left + 0.5 ||
          labelA.bottom <= labelB.top + 0.5 ||
          labelB.bottom <= labelA.top + 0.5;
        expect(apart).toBe(true);
      }
    }
  };

  await checkLayout();
  const track = slider.locator(".slider-track");
  await scrollIntoSettledView(track);
  const trackY = (await track.boundingBox())!.y;
  const from = (await thumbs.nth(1).boundingBox())!;
  const to = (await thumbs.nth(2).boundingBox())!;
  const y = from.y + from.height / 2;
  await page.mouse.move(from.x + from.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width + 2, y, { steps: 10 });
  expect((await track.boundingBox())!.y).toBe(trackY);
  await page.mouse.up();
  await checkLayout();
});

test("band tooltip follows the handle and stays inside the field", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/number-input#bands");
  const slider = field(page, "Effectiveness");
  const thumb = slider.getByRole("slider");
  const tip = slider.locator(".slider-band-tip");
  await expect(thumb).toHaveAttribute("aria-valuetext", "65%, Typical");
  await expect(tip).toBeHidden();

  await scrollIntoSettledView(thumb);
  const thumbBox = (await thumb.boundingBox())!;
  await page.mouse.move(
    thumbBox.x + thumbBox.width / 2,
    thumbBox.y + thumbBox.height / 2,
  );
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText("Typical");

  // A press on the track, away from the handle, drags the handle without
  // ever hovering it. The tooltip still sits under the handle.
  const trackBox = (await slider.locator(".slider-track").boundingBox())!;
  await page.mouse.move(trackBox.x + trackBox.width * 0.8, trackBox.y + 2);
  await expect(tip).toBeHidden();
  await page.mouse.down();
  await page.mouse.move(trackBox.x + trackBox.width * 0.9, trackBox.y + 40, {
    steps: 5,
  });
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText("High");
  const dragged = (await thumb.boundingBox())!;
  const draggedTip = (await tip.boundingBox())!;
  expect(
    Math.abs(
      draggedTip.x + draggedTip.width / 2 - (dragged.x + dragged.width / 2),
    ),
  ).toBeLessThanOrEqual(1);
  expect(draggedTip.y).toBeGreaterThanOrEqual(dragged.y + dragged.height);
  await page.mouse.up();
  await expect(tip).toBeHidden();

  // At the end of the track a centered tooltip would overhang the field.
  await page.keyboard.press("End");
  await expect(thumb).toHaveAttribute("aria-valuetext", "100%, High");
  await expect(tip).toBeVisible();
  const containerBox = (await slider
    .locator(".slider-container")
    .boundingBox())!;
  const endTip = (await tip.boundingBox())!;
  expect(endTip.x + endTip.width).toBeLessThanOrEqual(
    containerBox.x + containerBox.width + 0.5,
  );
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
});

test("band edges line up with the handle, and Tab shows the tooltip", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/number-input#bands");
  const range = field(page, "Dose effect");
  const thumbs = range.getByRole("slider");
  const tips = range.locator(".slider-band-tip");

  // A handle on a band's upper edge is centered on that edge, not past it.
  await thumbs.first().focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await expect(thumbs.first()).toHaveAttribute("aria-valuetext", "25, Mild");
  const handle = (await thumbs.first().boundingBox())!;
  const band = (await range.locator(".slider-band").first().boundingBox())!;
  expect(
    Math.abs(handle.x + handle.width / 2 - (band.x + band.width)),
  ).toBeLessThanOrEqual(1.5);

  // After a mouse drag the focused handle keeps its tooltip hidden.
  await scrollIntoSettledView(thumbs.first());
  const lower = (await thumbs.first().boundingBox())!;
  await page.mouse.move(lower.x + lower.width / 2, lower.y + lower.height / 2);
  await page.mouse.down();
  await page.mouse.move(lower.x - 20, lower.y + 40, { steps: 3 });
  await page.mouse.up();
  await expect(tips.first()).toBeHidden();

  // Tabbing back in from the other handle brings it back, on that handle
  // alone.
  await thumbs.nth(1).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(thumbs.first()).toBeFocused();
  await expect(tips.first()).toBeVisible();
  await expect(tips.nth(1)).toBeHidden();
});
