import { describe, expect, it } from "vitest";
import { changeFilters, DEFAULT_FILTERS, filterExercises, parseFilters, search, type Filters } from "@/lib/progress-filters";
import { bodyweightSummary, compact, exerciseSummary, formatPercent, formatSet, parseWeight, strengthSummary, weeklySummary } from "@/lib/progress-format";
import type { ExerciseCount, Muscle, WeekPoint } from "@/lib/stats";

const groups: Record<string, Muscle> = { bench: "Chest", row: "Back" };
const groupOf = (id: string) => groups[id] ?? null;
const exercises: ExerciseCount[] = [
  { id: "bench", title: "Incline Bench Press (Smith Machine)", muscle: "Chest", sessions: 30 },
  { id: "press", title: "Bench Press (Barbell)", muscle: "Chest", sessions: 10 },
  { id: "row", title: "Cable Row", muscle: "Back", sessions: 5 },
];

describe("changeFilters", () => {
  const from = (filters: Partial<Filters>): Filters => ({ ...DEFAULT_FILTERS, ...filters });
  it("adds and removes muscle groups, in a fixed order", () => {
    const back = changeFilters(from({}), { type: "muscle", muscle: "Back" }, groupOf);
    const both = changeFilters(back, { type: "muscle", muscle: "Chest" }, groupOf);
    expect(both.muscles).toEqual(["Chest", "Back"]);
    expect(changeFilters(both, { type: "muscle", muscle: "Back" }, groupOf).muscles).toEqual(["Chest"]);
  });
  it("lets go of an exercise outside the chosen groups", () => {
    const filters = from({ view: "exercise", exerciseId: "bench" });
    expect(changeFilters(filters, { type: "muscle", muscle: "Back" }, groupOf).exerciseId).toBeNull();
    expect(changeFilters(filters, { type: "muscle", muscle: "Chest" }, groupOf).exerciseId).toBe("bench");
  });
  it("opens the exercise view on choosing an exercise, and drops groups that hide it", () => {
    const next = changeFilters(from({ muscles: ["Back"] }), { type: "exercise", id: "bench" }, groupOf);
    expect(next).toMatchObject({ view: "exercise", exerciseId: "bench", muscles: [] });
  });
});

describe("parseFilters", () => {
  it("restores what was stored and ignores nonsense", () => {
    const stored: Filters = { view: "exercise", muscles: ["Legs"], exerciseId: "x", period: "1Y", metric: "volume" };
    expect(parseFilters(JSON.stringify(stored))).toEqual(stored);
    expect(parseFilters("{")).toEqual(DEFAULT_FILTERS);
    expect(parseFilters('{"view":"hack","muscles":["Tail"],"period":5}')).toEqual(DEFAULT_FILTERS);
  });
});

describe("filterExercises", () => {
  const list = [
    { title: "Bench Press (Barbell)", muscle: "Chest" as const },
    { title: "Straight Leg Deadlift", muscle: "Legs" as const },
    { title: "Leg Press", muscle: "Legs" as const },
    { title: "Overhead Press", muscle: "Shoulders" as const },
  ];
  const titles = (text: string, muscle: Muscle | null = null) => filterExercises(list, text, muscle).map((e) => e.title);

  it("finds by name, muscle group and short name, within the chosen group", () => {
    expect(titles("")).toHaveLength(4);
    expect(titles("", "Legs")).toEqual(["Straight Leg Deadlift", "Leg Press"]);
    expect(titles(" PRESS ", "Legs")).toEqual(["Leg Press"]);
    expect(titles("hams")).toEqual(["Straight Leg Deadlift", "Leg Press"]);
    expect(titles("sldl")).toEqual(["Straight Leg Deadlift"]);
    expect(titles("ohp")).toEqual(["Overhead Press"]);
    expect(titles("bench", "Legs")).toEqual([]);
    expect(titles("constructor")).toEqual([]);
  });
});

describe("search", () => {
  it("finds exercises on part of the name, most trained first", () => {
    expect(search("bench", exercises).map((h) => h.kind === "exercise" && h.exercise.id)).toEqual(["bench", "press"]);
    expect(search("press bar", exercises)).toHaveLength(1);
  });
  it("finds muscle groups, also by everyday words, but only trained ones", () => {
    expect(search("chest", exercises)[0]).toEqual({ kind: "muscle", muscle: "Chest" });
    expect(search("lats", exercises)[0]).toEqual({ kind: "muscle", muscle: "Back" });
    expect(search("legs", exercises)).toEqual([]);
    expect(search("  ", exercises)).toEqual([]);
  });
});

describe("summaries", () => {
  const point = (date: string, value: number) => ({ date, value, pr: false, sets: [] });
  it("reads as one line", () => {
    expect(exerciseSummary("Bench", "e1rm", [point("2026-09-01", 70), point("2026-12-01", 80)], "3M", "kg")).toBe(
      "Bench est. 1RM: 70 → 80 kg (+14%) in 3 months",
    );
    expect(exerciseSummary("Bench", "reps", [point("2026-03-01", 1200), point("2026-12-01", 900)], "All", "kg")).toBe(
      "Bench reps: 1,200 → 900 reps (−25%) since Mar 2026",
    );
    expect(exerciseSummary("Bench", "heaviest", [point("2026-12-01", 80)], "4W", "kg")).toBe("Bench heaviest set: 80 kg, one workout so far");
    expect(strengthSummary([{ date: "2026-09-01", value: 0 }, { date: "2026-12-01", value: 8.04 }], "3M")).toBe(
      "Overall strength: +8% in 3 months",
    );
    const weight = (date: string, average: number) => ({ date, value: average, average });
    expect(bodyweightSummary([weight("2026-09-01", 82), weight("2026-12-01", 80.5)], "3M", "kg")).toBe("Bodyweight: 82 → 80.5 kg (−1.8%) in 3 months");
  });
  it("compares complete weeks", () => {
    const week = (value: number, partial = false): WeekPoint => ({ date: "2026-12-07", value, partial, trend: null });
    expect(weeklySummary("Chest", "volume", [week(5000), week(6000), week(10, true)], "4W", "kg")).toBe("Chest volume: 5,000 → 6,000 kg a week (+20%) in 4 weeks");
    expect(weeklySummary("Chest", "volume", [week(400, true)], "4W", "kg")).toBe("Chest volume: 400 kg this week");
  });
  it("formats sets, percentages and typed weights", () => {
    expect(formatSet(["n", 14.75, 6], "kg")).toBe("14.75 × 6");
    expect(formatSet(["d", null, 12], "kg")).toBe("12 reps drop");
    expect(formatPercent(0)).toBe("0%");
    expect([949.6, 7881, 9999, 31092].map(compact)).toEqual(["950", "7.9k", "10k", "31k"]);
    expect(parseWeight("82,5", "kg")).toBe(82.5);
    expect(parseWeight("180", "lb")).toBeCloseTo(81.65, 2);
    expect(parseWeight("abc", "kg")).toBeNull();
  });
});
