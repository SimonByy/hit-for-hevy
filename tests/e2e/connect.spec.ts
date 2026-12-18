import { expect, test } from "@playwright/test";

test.describe("connect screen", () => {
  test("shows the title, the sign-in link and the disclaimer", async ({ page }) => {
    await page.goto("/connect");
    await expect(page.getByRole("heading", { name: "Sign in with Hevy", level: 1 })).toBeVisible();

    await expect(page.getByRole("button", { name: "Continue with Hevy" })).toBeVisible();

    await expect(page.getByText("Not made by or affiliated with Hevy.")).toBeVisible();
  });

  test("has no horizontal scroll at 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/connect");
    const scrollWidth = await page.evaluate(() => document.scrollingElement?.scrollWidth ?? 0);
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });
});

test.describe("connect done page", () => {
  test("without a handoff it says connected and continues to the app", async ({ page }) => {
    await page.goto("/connect/done");
    await expect(page.getByRole("heading", { name: "You're connected", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/");
  });

  test("with a handoff it asks to continue and finish in Done", async ({ page }) => {
    await page.goto(`/connect/done?h=${"a".repeat(64)}`);
    await expect(page.getByRole("heading", { name: "Almost there", level: 1 })).toBeVisible();
    await expect(page.getByText("Tap Continue to finish signing in.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  });
});

test.describe("guard without a session", () => {
  for (const path of ["/", "/today", "/plan", "/settings", "/onboarding/health"]) {
    test(`${path} ends on /welcome`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/welcome$/);
    });
  }
});

test.describe("welcome", () => {
  test("shows the app and starts at sign-in", async ({ page }) => {
    await page.goto("/welcome");
    await expect(page.getByRole("heading", { name: "HIT for Hevy", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Get started" })).toHaveAttribute("href", "/connect");
    const width = await page.evaluate(() => document.scrollingElement!.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);
  });
});
