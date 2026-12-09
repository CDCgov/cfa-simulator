import { test, expect } from "@playwright/test";

test("option groups are named by their heading and filter with their options", async ({
  page,
}) => {
  await page.goto("./cfasim-ui/components/select-box");

  const select = page.getByRole("combobox", {
    name: "Jurisdiction",
    exact: true,
  });
  await select.click();
  const west = page.getByRole("group", { name: "West" });
  await expect(west.getByRole("option")).toHaveText([
    "California",
    "Oregon",
    "Washington",
  ]);
  // Arrow keys skip the Northeast heading. reka moves focus on a timer, so
  // wait for each step to land before the next key.
  await expect(west.getByRole("option", { name: "Oregon" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(west.getByRole("option", { name: "Washington" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("option", { name: "Massachusetts" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(select).toHaveText("Massachusetts");

  const autocomplete = page.getByRole("combobox", {
    name: "Location",
    exact: true,
  });
  await autocomplete.fill("ver");
  const northeast = page.getByRole("group", { name: "Northeast" });
  await expect(northeast.getByRole("option")).toHaveText(["Vermont"]);
  await expect(page.getByRole("group", { name: "West" })).toBeHidden();
  await northeast.getByRole("option", { name: "Vermont" }).click();
  await expect(autocomplete).toHaveValue("Vermont");
});
