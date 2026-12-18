// Takes the store screenshots at iPhone size (390x844 @3x) from the local dev server.
// Signs a session cookie for the given user id with SESSION_SECRET from .env.local; never prints secrets.
import { readFileSync, mkdirSync } from "node:fs";
import { createHmac } from "node:crypto";
import { chromium } from "@playwright/test";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }),
);
const [uid, secretEncoding = "base64"] = process.argv.slice(2);
const secret = Buffer.from(env.SESSION_SECRET, secretEncoding);
const body = Buffer.from(JSON.stringify({ uid, exp: Date.now() + 3600_000 })).toString("base64url");
const token = `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;

mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
for (const scheme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: scheme });
  await ctx.addCookies([{ name: "hit_session", value: token, url: `http://localhost:${process.env.PORT ?? 3000}` }]);
  const page = await ctx.newPage();
  for (const [name, path] of [["1-today", "/today"], ["2-plan", "/plan"], ["3-settings", "/settings"]]) {
    await page.goto(`http://localhost:${process.env.PORT ?? 3000}${path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `docs/screenshots/${name}-${scheme}.png` });
    console.log(scheme, path, "->", page.url());
  }
  // The explanation sheet behind the first exercise's info button.
  await page.goto(`http://localhost:${process.env.PORT ?? 3000}/today`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /How the targets are set/ }).first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `docs/screenshots/4-why-${scheme}.png` });
  await ctx.close();
}
await browser.close();
