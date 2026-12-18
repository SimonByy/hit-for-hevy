import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

const appOrigin = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

test.describe("login handoff", () => {
  test("an unknown secret is not ready", async ({ request }) => {
    const secret = randomBytes(32).toString("base64url");
    const response = await request.post("/api/auth/handoff", {
      data: { secret },
      headers: { Origin: appOrigin },
    });
    expect(response.status()).toBe(404);
    expect((await response.json()).error).toBe("not_ready");
  });

  test("a handoff from another site is refused", async ({ request }) => {
    const secret = randomBytes(32).toString("base64url");
    const response = await request.post("/api/auth/handoff", {
      data: { secret },
      headers: { Origin: "https://example.com" },
    });
    expect(response.status()).toBe(403);
  });

  test("/connect/done shows the connected message", async ({ page }) => {
    await page.goto("/connect/done");
    await expect(page.getByRole("heading", { name: "You're connected", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/");
  });

  test("an invalid handoff hash still redirects to Hevy", async ({ request }) => {
    const response = await request.get("/api/auth/login?h=xyz", { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    expect(response.headers().location).toMatch(/^https:\/\/hevy\.com\/oauth\/authorize/);
  });
});
