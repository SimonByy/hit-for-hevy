// Takes the store screenshots at iPhone size (390x844 @3x) from the local dev server.
// Signs a session cookie for the given user id with SESSION_SECRET from .env.local; never prints secrets.
import { readFileSync, mkdirSync } from "node:fs";
import { createHmac, randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }),
);
const [uid, secretEncoding = "base64"] = process.argv.slice(2);
const secret = Buffer.from(env.SESSION_SECRET, secretEncoding);
const sign = (id) => {
  const body = Buffer.from(JSON.stringify({ uid: id, exp: Date.now() + 3600_000 })).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
};

/** The repo is public: the rings get sample values, never someone's real night. */
const sampleNight = (page) =>
  page.evaluate(() => {
    const samples = [["7h40", "", 0.96], ["62 ms", "Normal", 1], ["54 bpm", "Normal", 1]];
    document.querySelectorAll("main ul.grid-cols-3 > li").forEach((li, i) => {
      const [value, note, fill] = samples[i];
      const spans = li.querySelectorAll(":scope > span:not(.sr-only)");
      spans[0].textContent = value;
      spans[1].textContent = note;
      const [track, old] = li.querySelectorAll("circle");
      old?.remove();
      const arc = track.cloneNode();
      const size = track.ownerSVGElement.width.baseVal.value;
      const length = 2 * Math.PI * track.r.baseVal.value;
      arc.removeAttribute("stroke-opacity");
      arc.setAttribute("stroke-linecap", "round");
      arc.setAttribute("stroke-dasharray", `${fill * length} ${length}`);
      arc.setAttribute("transform", `rotate(-90 ${size / 2} ${size / 2})`);
      track.after(arc);
    });
  });

/** Progress and Goals are shown with a made-up user, removed again afterwards. */
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
async function addSampleUser() {
  const id = randomUUID();
  const ok = ({ error }) => { if (error) throw new Error(error.message); };
  const ago = (days) => new Date(Date.now() - days * 864e5);
  ok(await db.from("users").insert({ id, hevy_user_id: `sample-${id}`, access_token_enc: "x", refresh_token_enc: "x", access_expires_at: new Date().toISOString() }));
  try {
    ok(await db.from("settings").insert({ user_id: id, goal: "maintain", folder_id: 1, folder_title: "Sample", onboarded_at: new Date().toISOString() }));
    ok(await db.from("workout_sync").insert({ user_id: id, events_since: new Date().toISOString(), next_page: null, page_count: 1, checked_at: ago(-30).toISOString() }));
    const lifts = [["S1", "Bench Press (Barbell)", "chest", 62.5, 1.25], ["S2", "Squat (Barbell)", "quadriceps", 85, 2], ["S3", "Bent Over Row (Barbell)", "lats", 55, 1], ["S4", "Overhead Press (Barbell)", "shoulders", 40, 0.6]];
    ok(await db.from("exercise_info").insert(lifts.map(([template_id, , muscle]) => ({ user_id: id, template_id, type: "weight_reps", muscle }))));
    const dips = [0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 2, 0, 0, 0];
    const reps = [5, 6, 5, 7, 5, 6, 7, 5, 6, 5, 6, 6, 7, 6];
    ok(await db.from("workouts").insert(dips.flatMap((dip, week) =>
      [0, 1].map((half) => ({
        user_id: id, workout_id: `w${week}-${half}`, started_at: ago((13 - week) * 7 + 3 - half * 2).toISOString(), title: half ? "Lower" : "Upper",
        exercises: lifts.filter((_, i) => (i === 1) === (half === 1)).map(([tid, title, , start, step]) => {
          const kg = Math.round((start + step * (week - dip)) * 2) / 2;
          return { id: tid, title, sets: [["n", kg, reps[week]], ["n", kg, reps[week] - 1], ["n", kg, reps[week] - 1]] };
        }),
      })))));
    ok(await db.from("bodyweight").insert([[40, 83.4], [30, 82.6], [20, 82.1], [10, 81.3], [1, 80.9]].map(([n, weight_kg]) => ({ user_id: id, date: ago(n).toISOString().slice(0, 10), weight_kg }))));
    ok(await db.from("goals").insert([
      { user_id: id, kind: "strength", template_id: "S1", title: "Bench Press (Barbell)", start_kg: 72.9, target_kg: 110 },
      { user_id: id, kind: "strength", template_id: "S2", title: "Squat (Barbell)", start_kg: 99.2, target_kg: 140 },
      { user_id: id, kind: "bodyweight", title: "", start_kg: 83.4, target_kg: 78 },
    ]));
    return id;
  } catch (e) {
    await db.from("users").delete().eq("id", id);
    throw e;
  }
}
const SET = process.env.SET ?? "training";
const sample = SET === "progress" ? await addSampleUser() : null;
const token = sign(sample ?? uid);

mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
try {
for (const scheme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: scheme });
  await ctx.addCookies([{ name: "hit_session", value: token, url: `http://localhost:${process.env.PORT ?? 3000}` }]);
  const page = await ctx.newPage();
  const base = `http://localhost:${process.env.PORT ?? 3000}`;
  if (SET === "progress") {
    await page.goto(`${base}/progress`, { waitUntil: "networkidle" });
    await page.getByText("Overall strength", { exact: true }).waitFor({ timeout: 60_000 });
    await page.screenshot({ path: `docs/screenshots/8-progress-${scheme}.png` });
    await page.getByRole("searchbox").fill("bench");
    await page.getByRole("button", { name: /^Bench Press/ }).first().click();
    const chart = page.getByRole("img", { name: /arrow keys/ });
    const box = await chart.boundingBox();
    await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `docs/screenshots/9-exercise-${scheme}.png` });
    await page.goto(`${base}/goals`, { waitUntil: "networkidle" });
    await page.getByText(/to go$/).first().waitFor();
    await page.screenshot({ path: `docs/screenshots/10-goals-${scheme}.png` });
  } else if (SET === "training") {
    // Run against the server with a pinned training-day clock (HIT_DEV_NOW), routine not logged yet.
    // 2-plan, 3-settings and 6-done are made with a made-up account: Settings shows the name of the user.
    for (const [name, path] of [["1-today", "/today"]]) {
      await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      if (path === "/today") await sampleNight(page);
      await page.screenshot({ path: `docs/screenshots/${name}-${scheme}.png` });
      console.log(scheme, path, "->", page.url());
    }
    // The explanation sheet behind the first exercise's info button.
    await page.goto(`${base}/today`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /How the targets are set/ }).first().click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `docs/screenshots/4-why-${scheme}.png` });
    // Changing one set by hand. Only the sheet is used; nothing is added to Hevy.
    await page.goto(`${base}/today`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Set 1: change target/ }).nth(1).click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Decrease reps" }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `docs/screenshots/5-edit-set-${scheme}.png` });
  } else {
    // Run against the server on the real date, after the day's workout is logged in Hevy.
    await page.goto(`${base}/today`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    // Not saved: this page lists someone's real sets. 6-done is made with a made-up workout.
    // The preview of the next time of today's routine ("Next Upper targets").
    const href = await page.getByRole("link", { name: /targets$/ }).first().getAttribute("href");
    await page.goto(`${base}${href}`, { waitUntil: "networkidle" });
    await page.getByRole("radio", { name: "Good night" }).waitFor({ timeout: 60_000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `docs/screenshots/7-plan-preview-${scheme}.png` });
    console.log(scheme, "live ->", page.url());
  }
  await ctx.close();
}
} finally {
  if (sample !== null) {
    const { error } = await db.from("users").delete().eq("id", sample);
    console.log("sample user removed:", !error);
  }
  await browser.close();
}
