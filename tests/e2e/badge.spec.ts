import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("the notification badge is a white logo with see-through rings", async ({ page }) => {
  await page.goto("/welcome");
  const seen = await page.evaluate(async () => {
    const bitmap = await createImageBitmap(await (await fetch("/badge-96")).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const draw = canvas.getContext("2d")!;
    draw.drawImage(bitmap, 0, 0);
    const { data } = draw.getImageData(0, 0, bitmap.width, bitmap.height);
    let clear = 0, solid = 0, colored = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) clear++;
      if (data[i + 3] === 255) solid++;
      if (data[i + 3]! > 200 && Math.min(data[i]!, data[i + 1]!, data[i + 2]!) < 250) colored++;
    }
    // From the middle straight up: center, opening, ring, outside.
    const up = [0, 10, 18, 26].map((y) => data[((48 - y) * bitmap.width + 48) * 4 + 3]);
    return { size: [bitmap.width, bitmap.height], clear, solid, colored, up, corner: data[3] };
  });
  expect(seen.size).toEqual([96, 96]);
  expect(seen.up).toEqual([255, 0, 255, 0]);
  expect(seen.corner).toBe(0);
  expect(seen.colored).toBe(0);
  expect(seen.clear).toBeGreaterThan(4000);
  expect(seen.solid).toBeGreaterThan(1000);
});

test("notifications use the badge, and keep the app icon", () => {
  const worker = readFileSync("public/sw.js", "utf8");
  expect(worker).toContain('icon: "/icon-192"');
  expect(worker).toContain('badge: "/badge-96"');
});
