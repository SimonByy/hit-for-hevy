import { expect, test, type Page } from "@playwright/test";

const BUSY = { status: 429, json: { error: "rate_limited", message: "Hevy is busy. Try again in a few minutes." } };
const WRITTEN = { status: 200, json: { status: "written", backupId: "b1" } };

/** Opens the targets with a stopped clock and answers each Add to Hevy with the next answer. Returns the calls. */
async function addWith(page: Page, answers: (typeof BUSY | typeof WRITTEN)[]) {
  const calls: unknown[] = [];
  await page.route("**/api/targets/apply", (route) => {
    calls.push(route.request().postDataJSON());
    return route.fulfill(answers[calls.length - 1] ?? BUSY);
  });
  await page.clock.install();
  await page.goto("/dev-targets");
  await page.getByRole("button", { name: "Add to Hevy" }).click();
  return calls;
}

test("waits 5 minutes after Hevy's limit and then adds the targets by itself", async ({ page }) => {
  const calls = await addWith(page, [BUSY, WRITTEN]);
  await expect(page.getByRole("status")).toContainText("Hevy takes no more changes right now");
  await expect(page.getByText(/^Trying again in [45]:\d\d$/)).toBeVisible();
  await page.clock.fastForward("04:30");
  expect(calls).toHaveLength(1);
  await page.clock.fastForward("00:31");
  await expect(page.getByText("Added to Hevy")).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
});

test("tries by itself only once", async ({ page }) => {
  const calls = await addWith(page, [BUSY, BUSY]);
  await expect(page.getByText(/^Trying again in/)).toBeVisible();
  await page.clock.fastForward("05:01");
  await expect(page.getByRole("button", { name: "Add to Hevy" })).toBeEnabled();
  await expect(page.getByText("Hevy is busy. Try again in a few minutes.")).toBeVisible();
  await page.clock.fastForward("06:00");
  expect(calls).toHaveLength(2);
});

test("Cancel stops the waiting", async ({ page }) => {
  const calls = await addWith(page, [BUSY, WRITTEN]);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Add to Hevy" })).toBeEnabled();
  await page.clock.fastForward("06:00");
  expect(calls).toHaveLength(1);
});
