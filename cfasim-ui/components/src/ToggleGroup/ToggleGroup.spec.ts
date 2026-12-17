import { test, expect } from "@playwright/test";

test("keyboard focus shows on a pressed primary item with borders", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/toggle-group");
  const pressed = page
    .getByRole("group", { name: "Bordered primary" })
    .getByRole("button", { pressed: true });
  await pressed.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(pressed).toBeFocused();
  const colors = await pressed.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      outlineWidth: style.outlineWidth,
      outline: style.outlineColor,
      fill: style.backgroundColor,
    };
  });
  expect(colors.outlineWidth).toBe("2px");
  expect(colors.outline).not.toBe(colors.fill);
});

test("compact controls share one height and center line in a row", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/toggle-group");
  const row = page.getByTestId("compact-row");
  const boxes = await row.evaluate((element) =>
    Array.from(element.children, (child) => {
      const { top, height } = child.getBoundingClientRect();
      return { top, height };
    }),
  );
  expect(boxes).toHaveLength(4);
  for (const box of boxes) {
    expect(box.height).toBe(28);
    expect(box.top).toBe(boxes[0].top);
  }
  const textCenters = await row
    .locator(
      "label, button[aria-pressed], button[role=radio], [role=combobox] > span:first-child",
    )
    .evaluateAll((elements) =>
      elements.map((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const { top, height } = range.getBoundingClientRect();
        return top + height / 2;
      }),
    );
  expect(Math.max(...textCenters) - Math.min(...textCenters)).toBeLessThan(1);
});
