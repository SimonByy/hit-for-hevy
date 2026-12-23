import { expect, test } from "@playwright/test";

async function setThemeCookie(context: import("@playwright/test").BrowserContext, value: string) {
  const url = test.info().project.use.baseURL ?? "http://localhost:3000";
  await context.addCookies([{ name: "hit_theme", value, url }]);
}

test.describe("appearance", () => {
  test("a dark cookie makes the page dark before anything else", async ({ page, context }) => {
    await setThemeCookie(context, "dark");
    await page.goto("/connect");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).toBe("rgb(20, 22, 27)");
  });

  test("a light cookie wins over a dark device setting", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await setThemeCookie(context, "light");
    await page.goto("/connect");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).toBe("rgb(242, 242, 247)");
  });
});

test.describe("style", () => {
  test("classic without a cookie, Soft glass with one, before anything else", async ({ page, context }) => {
    await page.goto("/connect");
    await expect(page.locator("html")).toHaveAttribute("data-look", "classic");
    const url = test.info().project.use.baseURL ?? "http://localhost:3000";
    await context.addCookies([{ name: "hit_look", value: "glass", url }]);
    await setThemeCookie(context, "dark");
    await page.goto("/connect");
    await expect(page.locator("html")).toHaveAttribute("data-look", "glass");
    // Next.js puts its own tags back after them. A browser takes the first one that fits.
    const color = await page.evaluate(
      () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((tag) => matchMedia(tag.media).matches)?.content,
    );
    expect(color).toBe("#11253C");
    const background = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(background).toBe("rgb(13, 17, 24)");
  });
});
