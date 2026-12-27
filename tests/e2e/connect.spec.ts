import { expect, test } from "@playwright/test";

test.describe("connect screen", () => {
  test("shows the title, the sign-in link and the disclaimer", async ({ page }) => {
    await page.goto("/connect");
    await expect(page.getByRole("heading", { name: "Sign in with Hevy", level: 1 })).toBeVisible();

    await expect(page.getByRole("button", { name: "Continue with Hevy" })).toBeVisible();

    await expect(page.getByText("Not made by or affiliated with Hevy.")).toBeVisible();
  });

  test("has no horizontal scroll", async ({ page }) => {
    await page.goto("/connect");
    const scrollWidth = await page.evaluate(() => document.scrollingElement?.scrollWidth ?? 0);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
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
    await expect(page.getByText("in the HIT app on this phone.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  });
});

test.describe("guard without a session", () => {
  for (const path of ["/", "/today", "/plan", "/progress", "/muscles", "/goals", "/settings", "/onboarding/health"]) {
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
    expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
});

test.describe("login approved in Safari, app reopened on the welcome screen", () => {
  test("claims the session from the welcome screen and continues", async ({ page }) => {
    const secret = "s".repeat(43);
    let claimed: unknown = null;
    await page.route("**/api/auth/handoff", async (route) => {
      claimed = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    });
    await page.goto("/welcome");
    await page.evaluate((s) => {
      window.localStorage.setItem("hit_handoff", JSON.stringify({ secret: s, createdAt: Date.now() }));
    }, secret);
    // A cold start of the app: the page loads fresh with the pending login in storage.
    await page.reload();
    await expect.poll(() => claimed).toEqual({ secret });
    // The app moves on right after the claim, so a read can land in the middle of that navigation.
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem("hit_handoff")).catch(() => "navigating"))
      .toBeNull();
  });

  test("ignores and clears a login older than ten minutes", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/auth/handoff", async (route) => {
      calls += 1;
      await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });
    await page.goto("/welcome");
    await page.evaluate(() => {
      window.localStorage.setItem("hit_handoff", JSON.stringify({ secret: "x".repeat(43), createdAt: Date.now() - 11 * 60 * 1000 }));
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.localStorage.getItem("hit_handoff"))).toBeNull();
    expect(calls).toBe(0);
  });
});
