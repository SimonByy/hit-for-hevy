import { expect, test, type Page } from "@playwright/test";

const sheet = (page: Page) => page.getByRole("dialog");
const tap = (page: Page, name: string) => sheet(page).getByRole("button", { name, exact: true }).click();
const steps = (page: Page) => page.evaluate(() => history.length);

/** Welcome, then the page with the sheet: one step back from it is Welcome. */
async function start(page: Page) {
  await page.goto("/welcome");
  await page.goto("/dev-sheet");
  await open(page);
}
async function open(page: Page) {
  await expect(async () => {
    if (!(await sheet(page).isVisible())) await page.getByRole("button", { name: "Open", exact: true }).click({ timeout: 1000 });
    await expect(sheet(page)).toBeVisible({ timeout: 500 });
  }).toPass();
}
async function backLeaves(page: Page) {
  await expect(sheet(page)).toBeHidden();
  await page.waitForTimeout(150);
  await expect(page).toHaveURL(/\/dev-sheet$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/welcome$/);
}

test.describe("back button with a sheet open, on Android", () => {
  test.beforeEach(({ userAgent }) => test.skip(!/Android/.test(userAgent ?? ""), "Android only"));

  test("closes only the sheet, every time", async ({ page }) => {
    await start(page);
    for (let i = 0; i < 3; i++) {
      await open(page);
      await page.goBack();
      await expect(sheet(page)).toBeHidden();
      await expect(page).toHaveURL(/\/dev-sheet$/);
    }
    await backLeaves(page);
  });

  for (const how of ["Escape", "backdrop", "button"] as const) {
    test(`closing with ${how} leaves no extra step`, async ({ page }) => {
      await start(page);
      if (how === "Escape") await page.keyboard.press("Escape");
      else if (how === "backdrop") await page.mouse.click(200, 60);
      else await tap(page, "Close");
      await backLeaves(page);
    });
  }

  test("a sheet after a sheet, then back", async ({ page }) => {
    await start(page);
    await tap(page, "Next sheet");
    await expect(page.getByRole("dialog", { name: "Second" })).toBeVisible();
    await page.goBack();
    await backLeaves(page);
  });

  test("a refresh with the sheet open changes nothing", async ({ page }) => {
    await start(page);
    await tap(page, "Refresh");
    await page.waitForTimeout(500);
    await tap(page, "Close");
    await backLeaves(page);
  });

  test("a sheet that may not close stays, and closes later", async ({ page }) => {
    await start(page);
    await tap(page, "Not busy");
    await page.goBack();
    await page.waitForTimeout(150);
    await expect(sheet(page)).toBeVisible();
    await tap(page, "Busy");
    await page.goBack();
    await backLeaves(page);
  });

  for (const how of ["Link", "Close and leave"] as const) {
    test(`${how} from a sheet goes there, and back once returns`, async ({ page }) => {
      await start(page);
      await sheet(page).getByText(how, { exact: true }).click();
      await expect(page.getByRole("heading", { name: "Sign in with Hevy" })).toBeVisible();
      await expect(page).toHaveURL(/\/connect$/);
      await page.waitForTimeout(150);
      await page.goBack();
      await expect(page).toHaveURL(/\/dev-sheet$/);
      // The page comes back as it was left. A sheet that is still open then closes first, as anywhere else.
      await expect(page.locator("h1", { hasText: "Sheet test" })).toBeVisible();
      await page.waitForTimeout(300);
      if (await sheet(page).isVisible()) await page.goBack();
      await expect(sheet(page)).toBeHidden();
      await expect(page).toHaveURL(/\/dev-sheet$/);
      await page.goBack();
      await expect(page).toHaveURL(/\/welcome$/);
    });
  }

  test("going to the same page from a sheet adds no step", async ({ page }) => {
    await start(page);
    await tap(page, "Close and stay");
    await backLeaves(page);
  });

  test("a reload with the sheet open does not break going back later", async ({ page }) => {
    await start(page);
    await page.reload();
    await expect(page.locator("h1", { hasText: "Sheet test" })).toBeVisible();
    await expect(sheet(page)).toBeHidden();
    await page.goBack();
    await page.waitForTimeout(1500);
    await page.getByRole("link", { name: "To sign-in" }).click();
    await expect(page.getByRole("heading", { name: "Sign in with Hevy" })).toBeVisible();
    await page.goBack();
    await expect(page.locator("h1:visible")).toHaveText("Sheet test");
  });

  test("closing keeps the scroll position the page asked for", async ({ page }) => {
    await page.goto("/dev-sheet");
    await expect(page.locator("h1", { hasText: "Sheet test" })).toBeVisible();
    await page.evaluate(() => scrollTo(0, 200));
    const before = 200;
    await open(page);
    await tap(page, "Close");
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(before);
    await open(page);
    await tap(page, "Close and go up");
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

test("on iPhone a sheet does not touch the history", async ({ page, userAgent }) => {
  test.skip(/Android/.test(userAgent ?? ""), "iPhone only");
  await page.goto("/dev-sheet");
  await expect(page.getByRole("heading", { name: "Sheet test" })).toBeVisible();
  const before = await steps(page);
  await open(page);
  expect(await steps(page)).toBe(before);
  await tap(page, "Close");
  await expect(sheet(page)).toBeHidden();
  expect(await steps(page)).toBe(before);
});
