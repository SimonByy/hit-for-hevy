import { describe, expect, it } from "vitest";
import type { Hits } from "@/lib/hits";
import { weekCard, workoutCard } from "@/lib/share";
import type { LoggedSet, LoggedWorkout } from "@/lib/stats";
import { weekRecap } from "@/lib/week";

const n = (kg: number | null, reps: number): LoggedSet => ["n", kg, reps];
const on = (date: string, id: string, ...sets: LoggedSet[]): LoggedWorkout => ({ date, title: "Upper", exercises: [{ id, title: id, sets }] });
const infos = { bench: { title: "Bench", type: "weight_reps", muscle: "chest" }, dip: { title: "Dip", type: "assisted_bodyweight", muscle: "chest" } };
const log = [
  on("2026-10-01", "bench", n(120, 5)),
  on("2026-12-14", "bench", n(100, 5)),
  on("2026-12-21", "bench", ["w", 60, 5], n(110, 5), n(110, 5)),
  on("2026-12-27", "dip", n(20, 8)),
  on("2026-12-28", "bench", n(125, 5)),
];

describe("weekRecap", () => {
  it("counts Monday to Sunday, without warm-ups and assistance", () => {
    const week = weekRecap(log, infos, "2026-12-21");
    expect(week).toMatchObject({ end: "2026-12-27", workouts: 2, sets: 3, volumeKg: 1100 });
    expect(week.trained).toEqual([true, false, false, false, false, false, true]);
  });
  it("compares growth with four weeks and PRs with everything before", () => {
    const week = weekRecap(log, infos, "2026-12-21");
    expect(week.best?.title).toBe("Bench");
    expect(week.best?.percent).toBeCloseTo(10);
    expect(week.prs).toEqual([]);
    expect(weekRecap(log, infos, "2026-12-28").prs).toEqual([{ id: "bench", title: "Bench", set: n(125, 5) }]);
  });
  it("has nothing to say about a first time or an empty week", () => {
    expect(weekRecap([on("2026-12-21", "bench", n(100, 5))], infos, "2026-12-21")).toMatchObject({ prs: [], best: null });
    expect(weekRecap([], infos, "2026-12-21")).toMatchObject({ workouts: 0, sets: 0, best: null });
  });
});

describe("share cards", () => {
  const exercise = (title: string, pr: boolean, ...sets: LoggedSet[]) => ({ title, pr, sets: sets.map((set) => ({ set, hit: true })) });
  const hits = (...exercises: Hits["exercises"]): Hits => ({ exercises, hit: 2, held: 0, prs: exercises.filter((e) => e.pr).length, total: 3 });

  it("puts PRs first with the best set, and leaves out what has no sets", () => {
    const card = workoutCard("Upper ", "2026-12-24", hits(exercise("Row", false, n(60, 8)), exercise("Bench", true, n(100, 5), n(100, 6)), exercise("Plank", false)), "kg");
    expect(card).toMatchObject({ headline: "Upper", kicker: "Thursday 24 Dec", more: 0 });
    expect(card?.rows).toEqual([{ title: "Bench", value: "100 × 6", pr: true }, { title: "Row", value: "60 × 8", pr: false }]);
    expect(card?.stats).toEqual([{ value: "1", label: "PR" }, { value: "2/3", label: "Targets hit" }, { value: "3", label: "Sets" }]);
  });
  it("shows five rows and counts the rest", () => {
    expect(workoutCard("Upper", "2026-12-24", hits(...Array.from({ length: 7 }, (_, i) => exercise(`e${i}`, false, n(10, 5)))), "kg")).toMatchObject({ more: 2 });
  });
  it("has no picture without sets", () => {
    expect(workoutCard("Upper", "2026-12-24", hits(), "kg")).toBeNull();
    expect(weekCard(weekRecap([], infos, "2026-12-21"), null, "kg")).toBeNull();
  });
  it("shows the week with its biggest step when there are no PRs", () => {
    const card = weekCard(weekRecap(log, infos, "2026-12-21"), { hit: 8, total: 10 }, "kg");
    expect(card).toMatchObject({ headline: "2 workouts", kicker: "21 Dec – 27 Dec", rows: [{ title: "Bench", value: "+10%", pr: false }] });
    expect(card?.stats.map((s) => s.value)).toEqual(["8/10", "1.1k kg", "3"]);
  });
});
