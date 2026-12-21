import { describe, expect, it } from "vitest";
import { planDays } from "@/lib/plan-days";
import { finishedSteps, forecast, type Slot } from "@/lib/rotation";

// A Wednesday.
const TODAY = "2026-12-16";
const slots: Slot[] = [
  { routineId: "u", title: "Upper" },
  { routineId: "l", title: "Lower" },
];
const routines = [{ id: "l", exercises: [{ title: "Squat", sets: 3 }, { title: "Plank", sets: 1 }] }];
const workout = (title: string, date: string, routine_id: string | null = null) => ({
  id: `${title}${date}`,
  title,
  start_time: `${date}T10:00:00Z`,
  routine_id,
  exercises: [{ title: "Bench", exercise_template_id: "b", sets: [{ type: "warmup", weight_kg: 90, reps: 1 }, { type: "normal", weight_kg: 80, reps: 5 }, { type: "normal", weight_kg: 77.5, reps: 6 }] }],
});
const plan = (workouts: ReturnType<typeof workout>[]) =>
  planDays({
    today: TODAY,
    timezone: "UTC",
    slots,
    days: forecast(slots, finishedSteps(workouts, [], slots, "UTC", TODAY), TODAY, false),
    workouts,
    routines,
  });

describe("planDays", () => {
  it("runs from Monday of last week for four weeks", () => {
    const days = plan([]);
    expect(days).toHaveLength(28);
    expect(days[0]?.date).toBe("2026-12-07");
    expect(days[27]?.date).toBe("2027-01-03");
    expect(days.at(-1)?.state).toBe("planned");
  });
  it("shows what was logged in the past and predicts the days after it", () => {
    const days = plan([workout("Upper", "2026-12-14")]);
    expect(days.slice(7, 14).map((d) => `${d.mark}:${d.state}`)).toEqual([
      "U:done", "–:none", "L:planned", "U:planned", "L:planned", "U:planned", "L:planned",
    ]);
    expect(days[7]?.workouts).toEqual([
      { title: "Upper", done: true, sets: { exercises: [{ title: "Bench", sets: [{ set: ["n", 80, 5], hit: null }, { set: ["n", 77.5, 6], hit: null }], pr: false }], hit: 0, held: 0, prs: 0, total: 0 } },
    ]);
    expect(days[9]?.workouts[0]).toMatchObject({
      done: false,
      targets: { href: "/today" },
      exercises: [{ title: "Squat", sets: 3 }, { title: "Plank", sets: 1 }],
    });
  });
  it("knows when later targets can be shown", () => {
    const days = plan([workout("Upper", "2026-12-14")]);
    expect(days[10]?.workouts[0]).toMatchObject({ targets: { href: "/today/2026-12-17/targets?from=plan" } });
    expect(days[11]?.workouts[0]).toMatchObject({ targets: { href: null, after: "After today" } });
  });
  it("shows today as done once it is logged, but not for a workout outside the rotation", () => {
    expect(plan([workout("Lower", TODAY)])[9]).toMatchObject({ state: "done", mark: "L" });
    const run = plan([workout("Running", TODAY)])[9];
    expect(run?.state).toBe("planned");
    expect(run?.workouts.map((w) => [w.title, w.done])).toEqual([["Running", true], ["Upper", false]]);
  });
});
