import { expect, test } from "@playwright/test";

// 20 h after 4 bench sets: chest has 4 x 0.5^(20/16) = 1.68 points, 31% fresh, and is fresh 28.0 h later.
test.beforeEach(async ({ page }) => {
  await page.goto("/dev-muscles");
  await expect(page.getByRole("button", { name: /^Chest:/ })).toBeVisible();
});

test("a muscle opens with what worked it, by tap and by keyboard", async ({ page }) => {
  const chest = page.getByRole("button", { name: "Chest: not ready, 31% fresh" });
  await expect(chest).toHaveCount(1);
  await page.locator('[data-muscle="chest"] path').first().click({ position: { x: 20, y: 20 } });
  const sheet = page.getByRole("dialog", { name: "Chest" });
  await expect(sheet).toContainText("31% fresh");
  // For a screen reader only, until a keyboard is used.
  expect((await sheet.getByRole("button", { name: "Close" }).boundingBox())?.height).toBeLessThan(2);
  await expect(sheet).toContainText("Fresh from tomorrow 16:00");
  await expect(sheet).toContainText("Bench Press (Barbell)Yesterday · 4 work setsDirect");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  await page.getByRole("button", { name: /^Triceps:/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Triceps" })).toContainText("Assisting");
  await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
  expect((await page.getByRole("button", { name: "Close" }).boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /^Triceps:/ })).toBeFocused();
});

test("all 16 muscles are one button each, and in the list", async ({ page }) => {
  await expect(page.locator('svg [role="button"][tabindex="0"]')).toHaveCount(16);
  await page.getByRole("button", { name: "All muscles" }).click();
  await page.getByRole("button", { name: "Calves Fresh", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Calves" })).toContainText("Fresh now");
  await expect(page.getByRole("dialog", { name: "Calves" })).toContainText("No work sets for this muscle.");
});

test("lists what is not counted and fits a 320px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByText("Sled Push")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
