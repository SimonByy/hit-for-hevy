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
    expect(background).toBe("rgb(17, 37, 60)");
  });

  test("a light cookie wins over a dark device setting", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await setThemeCookie(context, "light");
    await page.goto("/connect");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).toBe("rgb(211, 231, 251)");
  });
});

const COLORS = { classic: { light: "#F2F2F7", dark: "#14161B" }, glass: { light: "#D3E7FB", dark: "#11253C" } };

test.describe("style", () => {
  for (const look of ["glass", "classic"] as const) {
    for (const theme of ["system", "light", "dark"] as const) {
      // iOS picks a color for the bar above a Home Screen app from the page. All it can look at has to agree.
      test(`${look}, ${theme}: one solid color at the top of the page`, async ({ page, context }) => {
        // Soft glass and System are what someone new gets.
        const url = test.info().project.use.baseURL ?? "http://localhost:3000";
        if (look === "classic") await context.addCookies([{ name: "hit_look", value: look, url }]);
        if (theme !== "system") await setThemeCookie(context, theme);
        for (const device of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: device });
          await page.goto("/connect");
          await expect(page.locator("html")).toHaveAttribute("data-look", look);
          const hex = COLORS[look][theme === "system" ? device : theme];
          const seen = await page.evaluate(() => ({
            tags: [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].filter((tag) => matchMedia(tag.media).matches).map((tag) => tag.content),
            body: getComputedStyle(document.body).backgroundColor,
            page: getComputedStyle(document.documentElement).backgroundColor,
            backdrop: getComputedStyle(document.body, "::before").backgroundColor,
          }));
          const rgb = `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
          expect(seen.tags).toEqual([hex]);
          expect(seen.body).toBe(rgb);
          if (look === "glass") expect([seen.page, seen.backdrop]).toEqual([rgb, rgb]);
        }
      });
    }
  }
});
