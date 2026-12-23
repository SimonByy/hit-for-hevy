import { describe, expect, it, vi } from "vitest";
import { niceTicks, curve, spreadDates } from "@/lib/chart-scale";
import { buildTargetNote, mergePinnedNotes, stripTargets } from "@/lib/notes";
import { planDays } from "@/lib/plan-days";
import { bodyweightSummary, compact, exerciseSummary, formatKg, formatPercent, formatSet, parseWeight, strengthSummary, weeklySummary } from "@/lib/progress-format";
import { search } from "@/lib/progress-filters";
import { computeTargets, explain, type Ctx, type PlanSet, type Session, type SetType } from "@/lib/progression";
import { finishedSteps, forecast, shortMarks, type Done, type Slot } from "@/lib/rotation";
import { readHistory, type HevyHistoryEntry } from "@/lib/routine";
import { addDays } from "@/lib/schedule";
import * as S from "@/lib/stats";

/* Random input, looking for impossible results. Seeded, so a failure can be repeated. Raise the counts to search wider. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const tools = (seed: number) => {
  const r = rng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)] as T;
  return { r, int, pick, chance: (p: number) => r() < p };
};
const bad = (text: string) => /NaN|Infinity|undefined|null|\[object/.test(text);

vi.setConfig({ testTimeout: 120_000 });

describe("fuzz: rotation", () => {
  it("stays the same plan for someone who follows it, and never leaves the order", () => {
    const failures: string[] = [];
    for (let seed = 1; seed <= 400; seed++) {
      const { int, pick, chance } = tools(seed);
      const slots: Slot[] = Array.from({ length: int(1, 8) }, () => (chance(0.25) ? { routineId: null, title: "" } : ((id) => ({ routineId: id, title: id }))(pick(["U", "L", "P"]))));
      if (!slots.some((s) => s.routineId)) continue;
      const show = slots.map((s) => s.routineId ?? "-").join("");
      let today = "2026-12-20";
      const done: Done[] = [];
      let expected: string[] | null = null;
      for (let step = 0; step < 24; step++) {
        const plan = [...forecast(slots, done, today, false).values()].map((d) => d.routineId ?? "-");
        if (expected !== null && expected.slice(0, 12).join("") !== plan.slice(0, 12).join("")) {
          failures.push(`${show} done=${done.map((d) => d.routineId).join("")} expected ${expected.slice(0, 12).join("")} got ${plan.slice(0, 12).join("")}`);
          break;
        }
        if (plan[0] !== "-") done.push({ date: today, routineId: plan[0] as string, title: plan[0] as string, skipped: chance(0.1) });
        expected = plan.slice(1);
        today = addDays(today, 1);
      }
    }
    expect(failures.length, failures.slice(0, 8).join("\n")).toBe(0);
  });
  it("makes marks that differ and stay short", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { int, pick } = tools(seed);
      const titles = Array.from({ length: int(1, 8) }, () => pick(["Upper", "Upper ", "upper", "Push 1", "Push 2", "💪 Push", "💪 Pull", "", " ", "A", "AB", "ABC", "ABCD", "Été", "Leg Day (Heavy)", "Leg Day (Light)", "腿", "背"]));
      const marks = [...shortMarks(titles).values()];
      expect(new Set(marks).size, titles.join("|") + " => " + marks.join("|")).toBe(marks.length);
      expect(marks.every((m) => [...m].length <= 4), marks.join("|")).toBe(true);
      expect(marks.every((m) => m.length > 0), titles.join("|")).toBe(true);
    }
  });
  it("shows every day once in the week strip, whatever was logged", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { int, pick, chance } = tools(seed);
      const zone = pick(["Europe/Brussels", "America/Los_Angeles", "Pacific/Auckland", "Pacific/Apia", "Asia/Kolkata", "America/St_Johns"]);
      const today = pick(["2026-03-29", "2026-10-25", "2026-12-31", "2027-01-01", "2028-02-29", "2026-11-01"]);
      const slots: Slot[] = [{ routineId: "U", title: "Upper" }, ...(chance(0.5) ? [{ routineId: null, title: "" }] : []), { routineId: "L", title: "Legs" }];
      const workouts = Array.from({ length: int(0, 20) }, (_, i) => ({
        id: `w${i}`, title: pick(["Upper", "Legs", "Run", "", " legs "]), routine_id: pick(["U", "L", null, "x"]),
        start_time: new Date(Date.parse(`${today}T12:00:00Z`) - int(-30, 400) * 3600_000).toISOString(),
        exercises: chance(0.2) ? undefined : [{ title: "Bench", exercise_template_id: "b", sets: chance(0.2) ? undefined : [{ type: pick(["normal", "warmup", "weird"]), weight_kg: pick([null, 0, 80]), reps: pick([null, 0, 8]) }] }],
      }));
      const done = finishedSteps(workouts, chance(0.3) ? [{ date: addDays(today, -int(0, 5)), routineId: "U", title: "Upper" }] : [], slots, zone, today);
      const days = planDays({ today, timezone: zone, slots, days: forecast(slots, done, today, chance(0.2)), workouts, routines: [] });
      expect(days).toHaveLength(28);
      expect(new Set(days.map((d) => d.date)).size).toBe(28);
      expect(days.filter((d) => d.label === "Today")).toHaveLength(1);
      // A logged set may lack a weight; what the page shows for it may not look broken.
      const shown = days.map((day) => ({
        ...day,
        workouts: day.workouts.map((w) =>
          w.done ? [w.title, w.sets.exercises.map((e) => [e.title, e.sets.map(({ set }) => formatSet(set, "kg"))])] : w,
        ),
      }));
      expect(bad(JSON.stringify(shown).replaceAll('"targets":null', "").replaceAll('"href":null', ""))).toBe(false);
    }
  });
});

describe("fuzz: targets", () => {
  it("always gives possible numbers and readable notes", () => {
    for (let seed = 1; seed <= 600; seed++) {
      const { int, pick, chance } = tools(seed);
      const unit = pick(["kg", "lb"] as const);
      const types: SetType[] = ["warmup", "normal", "failure", "dropset"];
      const plan: PlanSet[] = Array.from({ length: int(0, 9) }, () => ({ type: pick(types), repRange: chance(0.5) ? null : { start: pick([null, 1, 5, 8]), end: pick([null, 5, 8, 12]) } }));
      const entries = Array.from({ length: int(0, 30) }, (_, i) => ({
        workout_id: `w${int(0, 6)}`, workout_start_time: pick(["2026-12-01T10:00:00Z", "2026-12-04T10:00:00Z", "2026-12-08T10:00:00Z", "not a date"]),
        set_type: pick(types), weight_kg: pick([null, 0, 0.5, 2.5, 20, 61.235, 100, 999]), reps: pick([null, 0, 1, 5, 8, 12, 200]), i,
      })) as unknown as HevyHistoryEntry[];
      const read = readHistory(pick(["weight_reps", "bodyweight_weighted", "bodyweight_reps", "reps_only", "bodyweight_assisted", "duration"]), entries);
      const byWorkout = new Map<string, Session>();
      for (const e of read.entries) {
        const s = byWorkout.get(e.workout_id) ?? { workoutId: e.workout_id, startTime: e.workout_start_time, sets: [], badNight: chance(0.2) };
        s.sets.push({ type: e.set_type, weightKg: e.weight_kg, reps: e.reps });
        byWorkout.set(e.workout_id, s);
      }
      const ctx: Ctx = { defaultRepRange: pick([{ min: 6, max: 10 }, { min: 1, max: 1 }, { min: 5, max: 100 }]), customRepRange: pick([undefined, { min: 5, max: 8 }]), stepKg: pick([0.5, 1.25, 2.268, 2.5, 50]), kind: read.kind, choice: pick(["none", "match", "train"] as const), badNightsInARow: int(0, 3), unit };
      const targets = computeTargets(plan, [...byWorkout.values()], ctx);
      const where = `seed ${seed} ${JSON.stringify({ plan, ctx, targets })}`;
      expect(targets.length).toBe(plan.length);
      for (const t of targets) {
        if (t.target) {
          expect(Number.isInteger(t.target.reps) && t.target.reps >= 1, where).toBe(true);
          expect(t.target.weightKg === null || (Number.isFinite(t.target.weightKg) && t.target.weightKg >= 0), where).toBe(true);
        }
        expect(bad(explain(t, ctx)), where).toBe(false);
        expect(explain(t, ctx).length, where).toBeGreaterThan(0);
      }
      const work = targets.find((t) => t.type === "normal")?.target;
      for (const t of targets) if (t.type === "warmup" && t.target && work) expect(t.target.weightKg ?? 0, where).toBeLessThanOrEqual((work.weightKg ?? 0) + 1e-9);
      const note = buildTargetNote(targets, unit);
      if (note !== null) {
        expect(bad(note), where).toBe(false);
        const mine = [pick(["seat 4", "line 1\nline 2", "", "🎯 my own target", "Set 1: slow", "Warm-up: 66 x 3", "  "]), ...(chance(0.3) ? ["second"] : [])];
        const merged = mergePinnedNotes(mine, note);
        expect(mergePinnedNotes(merged, note)).toEqual(merged);
        expect(stripTargets(merged)).toEqual(mine);
      }
    }
  });
});

describe("fuzz: progress", () => {
  it("has no impossible numbers, texts or double dates", () => {
    const types = ["weight_reps", "bodyweight_weighted", "bodyweight_assisted", "reps_only", "duration", "distance_duration", "new_type"];
    for (let seed = 1; seed <= 60; seed++) {
      const { int, pick, chance } = tools(seed);
      const today = pick(["2026-12-20", "2027-01-01", "2026-03-29", "2028-02-29"]);
      const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
      const infos: S.ExerciseInfos = Object.fromEntries(ids.filter(() => chance(0.9)).map((id) => [id, { title: pick([`Lift ${id}`, "Same name", ""]), type: pick(types), muscle: pick(["chest", "lats", "abdominals", "cardio", "", "quadriceps"]) }]));
      const set = (): S.LoggedSet => [pick(["w", "n", "n", "f", "d"] as const), pick([null, 0, 0.25, 20, 60, 100, 500]), pick([null, 0, 1, 5, 8, 12, 13, 50])];
      const workouts: S.LoggedWorkout[] = Array.from({ length: pick([0, 1, 2, 5, 30, 90]) }, () => ({
        date: addDays(today, -pick([int(0, 8), int(0, 60), int(0, 500)])), title: "w",
        exercises: Array.from({ length: int(0, 4) }, () => ({ id: pick(ids), title: "x", sets: Array.from({ length: int(0, 4) }, set) })),
      })).sort((a, b) => a.date.localeCompare(b.date));
      const unit = pick(["kg", "lb"] as const);
      for (const period of S.PERIODS) {
        const from = S.periodStart(period, today);
        const daily = period === "1W";
        const muscles = pick([[], ["Chest"], ["Back", "Core"], ["Other"]] as S.Muscle[][]);
        const strength = S.overallStrength(workouts, infos, from, muscles, daily);
        const weekly = S.weeklySeries(workouts, infos, muscles, pick(["volume", "reps"] as const), from, today);
        const seven = S.dailySeries(workouts, infos, muscles, "volume", today);
        const totals = S.periodTotals(workouts, infos, muscles, from, today);
        const lifts = S.mainLifts(workouts, infos, muscles, from, daily);
        const periods = S.liftPeriods(workouts, infos, lifts, from, daily);
        const weeks = S.liftWeeks(workouts, infos, lifts, S.weekStart(today));
        const out = { strength, weekly, seven, totals, periods, weeks };
        const where = `seed ${seed} ${period} ${JSON.stringify(out).slice(0, 900)}`;
        const walk = (v: unknown): boolean => (typeof v === "number" ? Number.isFinite(v) : v && typeof v === "object" ? Object.values(v).every(walk) : true);
        expect(walk(out), where).toBe(true);
        for (const list of [strength.points, weekly, seven.points, ...periods.map((p) => p.points)]) {
          expect(new Set(list.map((p) => p.date)).size, where).toBe(list.length);
          expect(list.every((p, i) => i === 0 || p.date > (list[i - 1] as { date: string }).date), where).toBe(true);
          expect(list.every((p) => p.date <= today), `future ${where}`).toBe(true);
        }
        const texts = [strengthSummary(strength.points, period), weeklySummary("X", "volume", weekly, period, unit), compact(totals.weeklyVolume), ...weeks.map((w) => formatSet(w.best, unit)), ...periods.map((p) => formatPercent((p.points.at(-1)!.score / p.points[0]!.score - 1) * 100))];
        for (const id of ids) {
          const type = infos[id]?.type ?? "weight_reps";
          for (const metric of ["heaviest", "volume", "reps", "e1rm"] as const) {
            const points = S.exerciseSeries(workouts, id, type, metric, from);
            expect(walk(points), where).toBe(true);
            expect(points.every((p) => p.date <= today), `future exercise ${where}`).toBe(true);
            texts.push(exerciseSummary("X", metric, points, period, unit));
            if (points.length) { const t = niceTicks(Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value)), 3); expect(t.length >= 2 && t.length <= 8 && t.every(Number.isFinite), JSON.stringify(t)).toBe(true); spreadDates(points.map((p) => p.date), 4); }
          }
        }
        expect(texts.filter(bad), where).toEqual([]);
      }
      const weights = [...new Map(Array.from({ length: int(0, 12) }, () => [addDays(today, -int(0, 40)), 60 + int(0, 400) / 10] as const))];
      const series = S.bodyweightSeries(weights, S.periodStart("4W", today));
      expect(bad(bodyweightSummary(series, "4W", unit))).toBe(false);
      search(pick(["", "(", "*", "a b", "💪", "same", "\\"]), S.exerciseCounts(workouts, infos));
    }
    expect(curve([])).toBe("");
  });
  it("reads a typed weight back the way it is shown", () => {
    for (let i = 1; i <= 4000; i++) {
      for (const unit of ["kg", "lb"] as const) {
        const text = String(i / 4).slice(0, 7);
        const kg = parseWeight(text, unit);
        if (kg === null) continue;
        expect(Math.abs(Number(formatKg(kg, unit).replace(",", "")) - Number(text)), `${text} ${unit}`).toBeLessThanOrEqual(Number(text) >= 1000 ? 0.5 : 0.0501);
      }
    }
  });
});
