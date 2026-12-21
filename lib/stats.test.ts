import { describe, expect, it } from "vitest";
import {
  bestOneRepMax,
  bodyweightSeries,
  compareWeeks,
  estimate1RM,
  exerciseCounts,
  exerciseSeries,
  isRecord,
  goalProgress,
  metricsFor,
  muscleOf,
  lastUsed,
  dailySeries,
  liftPeriods,
  liftPoints,
  liftWeeks,
  mainLifts,
  overallStrength,
  periodStart,
  periodTotals,
  weeklySeries,
  type ExerciseInfos,
  type LoggedSet,
  type LoggedWorkout,
} from "@/lib/stats";

const infos: ExerciseInfos = {
  bench: { title: "Bench Press (Barbell)", type: "weight_reps", muscle: "chest" },
  squat: { title: "Squat (Barbell)", type: "weight_reps", muscle: "quadriceps" },
  pullup: { title: "Pull Up", type: "bodyweight_reps", muscle: "lats" },
  assisted: { title: "Pull Up (Assisted)", type: "bodyweight_assisted_reps", muscle: "lats" },
};
const day = (date: string, id: string, ...sets: LoggedSet[]): LoggedWorkout => ({
  date,
  title: "W",
  exercises: [{ id, title: id, sets }],
});

describe("estimate1RM", () => {
  it("uses Epley up to 12 reps, and the weight itself for one rep", () => {
    expect(estimate1RM(80, 5)).toBeCloseTo(93.33, 2);
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(60, 13)).toBeNull();
    expect(estimate1RM(0, 5)).toBeNull();
    expect(estimate1RM(null, 5)).toBeNull();
  });
});

describe("exerciseSeries", () => {
  const workouts = [
    day("2026-11-02", "bench", ["w", 200, 1], ["n", 70, 5]),
    day("2026-11-09", "bench", ["n", 75, 5], ["n", 70, 8]),
    day("2026-11-16", "bench", ["n", 72.5, 5]),
    day("2026-11-23", "bench", ["n", 80, 5]),
  ];
  it("ignores warm-ups and marks new all-time bests, not the first time", () => {
    const points = exerciseSeries(workouts, "bench", "weight_reps", "heaviest", null);
    expect(points.map((p) => [p.value, p.pr])).toEqual([[70, false], [75, true], [72.5, false], [80, true]]);
  });
  it("judges PRs against workouts before the period", () => {
    const points = exerciseSeries([day("2026-01-01", "bench", ["n", 90, 5]), ...workouts], "bench", "weight_reps", "heaviest", "2026-11-01");
    expect(points).toHaveLength(4);
    expect(points.some((p) => p.pr)).toBe(false);
  });
  it("adds up volume and reps, and merges two workouts on one day", () => {
    const twice = [day("2026-11-02", "bench", ["n", 50, 10]), day("2026-11-02", "bench", ["n", 60, 5])];
    expect(exerciseSeries(twice, "bench", "weight_reps", "volume", null)[0]).toMatchObject({ value: 800, pr: false });
    expect(exerciseSeries(twice, "bench", "weight_reps", "reps", null)[0]?.value).toBe(15);
  });
});

describe("metricsFor", () => {
  it("offers only what makes sense for the type", () => {
    expect(metricsFor("weight_reps", [["n", 80, 5]])).toEqual(["strength", "heaviest", "volume", "reps", "e1rm"]);
    expect(metricsFor("weight_reps", [["n", 20, 20]])).toEqual(["strength", "heaviest", "volume", "reps"]);
    expect(metricsFor("bodyweight_reps", [["n", null, 10]])).toEqual(["strength", "reps"]);
    expect(metricsFor("bodyweight_assisted_reps", [["n", 30, 10]])).toEqual(["strength", "reps"]);
    expect(metricsFor("duration", [["n", null, null]])).toEqual([]);
  });
});

describe("weeklySeries", () => {
  const today = "2026-12-16"; // a Wednesday
  const workouts = [
    day("2026-11-16", "bench", ["n", 100, 10]),
    day("2026-11-19", "bench", ["n", 100, 10]),
    day("2026-11-30", "bench", ["n", 100, 5]),
    day("2026-12-01", "squat", ["n", 100, 50]),
    day("2026-12-07", "bench", ["n", 100, 10]),
    day("2026-12-15", "bench", ["n", 100, 1]),
  ];
  it("sums per week from Monday, with empty weeks as 0 and the running week marked", () => {
    const weeks = weeklySeries(workouts, infos, ["Chest"], "volume", null, today);
    expect(weeks.map((w) => [w.date, w.value, w.partial])).toEqual([
      ["2026-11-16", 2000, false],
      ["2026-11-23", 0, false],
      ["2026-11-30", 500, false],
      ["2026-12-07", 1000, false],
      ["2026-12-14", 100, true],
    ]);
    expect(weeks[3]?.trend).toBe(875);
    expect(weeks[4]?.trend).toBeNull();
    expect(compareWeeks(weeks)).toEqual({ from: 1000, to: 750 });
  });
  it("combines muscle groups, and takes everything without a choice", () => {
    const both = weeklySeries(workouts, infos, ["Chest", "Legs"], "volume", null, today);
    expect(both[2]?.value).toBe(5500);
    expect(weeklySeries(workouts, infos, [], "volume", null, today)[2]?.value).toBe(5500);
  });
  it("is empty when the group was never trained", () => {
    expect(weeklySeries(workouts, infos, ["Core"], "volume", null, today)).toEqual([]);
  });
});

describe("overallStrength", () => {
  it("averages each lift's own change", () => {
    const workouts = [
      day("2026-11-02", "bench", ["n", 100, 1]),
      day("2026-11-03", "squat", ["n", 200, 1]),
      day("2026-11-09", "bench", ["n", 110, 1]),
      day("2026-11-10", "squat", ["n", 220, 1]),
    ];
    const { points, lifts } = overallStrength(workouts, infos, null);
    expect(points.map((p) => Math.round(p.value))).toEqual([0, 10]);
    expect(lifts).toHaveLength(2);
  });
  it("does not jump when a lift starts later", () => {
    const workouts = [
      day("2026-11-02", "bench", ["n", 100, 1]),
      day("2026-11-09", "bench", ["n", 100, 1]),
      day("2026-11-10", "squat", ["n", 300, 1]),
      day("2026-11-16", "bench", ["n", 100, 1]),
      day("2026-11-17", "squat", ["n", 300, 1]),
    ];
    expect(overallStrength(workouts, infos, null).points.every((p) => Math.abs(p.value) < 1e-9)).toBe(true);
  });
  it("does not add up the same gain when lifts are trained in different weeks", () => {
    const workouts = [
      day("2026-11-02", "bench", ["n", 100, 1]),
      day("2026-11-03", "squat", ["n", 200, 1]),
      day("2026-11-09", "bench", ["n", 110, 1]),
      day("2026-11-17", "squat", ["n", 220, 1]),
    ];
    const { points } = overallStrength(workouts, infos, null);
    expect(points[points.length - 1]?.value).toBeCloseTo(10, 6);
  });
  it("shows the strength of one muscle group", () => {
    const workouts = [
      day("2026-11-02", "bench", ["n", 100, 1]),
      day("2026-11-03", "squat", ["n", 200, 1]),
      day("2026-11-09", "bench", ["n", 120, 1]),
      day("2026-11-10", "squat", ["n", 200, 1]),
    ];
    const chest = overallStrength(workouts, infos, null, ["Chest"]);
    expect(chest.lifts).toEqual(["bench"]);
    expect(chest.points.at(-1)?.value).toBeCloseTo(20, 6);
    expect(overallStrength(workouts, infos, null, ["Core"]).points).toEqual([]);
  });
  it("leaves out bodyweight and assisted exercises", () => {
    const workouts = [day("2026-11-02", "assisted", ["n", 40, 5]), day("2026-11-09", "assisted", ["n", 20, 5])];
    expect(overallStrength(workouts, infos, null).points).toEqual([]);
  });
});

describe("main lifts", () => {
  const workouts = [
    day("2026-11-03", "bench", ["w", 150, 1], ["n", 80, 5]),
    day("2026-11-10", "bench", ["n", 85, 5], ["n", 60, 12]),
    day("2026-11-11", "pullup", ["n", null, 8], ["n", null, 10]),
    day("2026-11-24", "bench", ["n", 90, 5]),
  ];
  it("shows the best set of a week and the change against the week before", () => {
    const [bench, pullup] = liftWeeks(workouts, infos, ["bench", "pullup", "squat"], "2026-11-09");
    expect(bench?.best).toEqual(["n", 85, 5]);
    expect(bench?.change).toBeCloseTo(6.25, 6);
    expect(pullup).toMatchObject({ measure: "reps", best: ["n", null, 10], change: null });
  });
  it("has no change when the week before was skipped", () => {
    expect(liftWeeks(workouts, infos, ["bench"], "2026-11-23")[0]?.change).toBeNull();
    expect(liftWeeks(workouts, infos, ["bench"], "2026-11-16")).toEqual([]);
  });
  it("compares the first and last day of the period", () => {
    const [bench] = liftPeriods(workouts, infos, ["bench"], "2026-11-05");
    expect(bench?.points).toHaveLength(2);
    expect(bench?.points[0]).toMatchObject({ date: "2026-11-09", set: ["n", 85, 5] });
    expect(bench?.points[1]?.score).toBeCloseTo(105, 6);
  });
  it("uses the best of each week, like the strength chart", () => {
    const two = [day("2026-11-02", "bench", ["n", 100, 1]), day("2026-11-09", "bench", ["n", 120, 1]), day("2026-11-11", "bench", ["n", 105, 1])];
    expect(liftPeriods(two, infos, ["bench"], null)[0]?.points.map((p) => p.score)).toEqual([100, 120]);
    expect(overallStrength(two, infos, null).points.at(-1)?.value).toBeCloseTo(20, 6);
  });
  it("counts workouts, PRs and the volume of an average week", () => {
    // Weeks of 2, 9, 16 and 23 November; today falls in the last one, so that one is left out.
    const all = periodTotals(workouts, infos, [], null, "2026-11-25");
    expect(all).toMatchObject({ workouts: 4, prs: 2 });
    expect(all.weeklyVolume).toBeCloseTo((400 + 425 + 720 + 0) / 3, 6);
    expect(periodTotals(workouts, infos, ["Back"], null, "2026-11-25")).toEqual({ workouts: 1, prs: 0, weeklyVolume: 0 });
  });
  it("picks the most trained lifts of the chosen muscle groups", () => {
    expect(mainLifts(workouts, infos, [], null)).toEqual(["bench", "pullup"]);
    expect(mainLifts(workouts, infos, ["Back"], null)).toEqual(["pullup"]);
  });
  it("finds the last used weight", () => {
    expect(lastUsed(workouts, "bench")).toEqual({ date: "2026-11-24", set: ["n", 90, 5] });
    expect(lastUsed(workouts, "squat")).toBeNull();
  });
});

describe("one week", () => {
  // The period runs from Monday 16 to Sunday 22 November.
  const from = "2026-11-16";
  const workouts = [
    day("2026-11-10", "bench", ["n", 95, 1]),
    day("2026-11-12", "bench", ["n", 100, 1]),
    day("2026-10-20", "squat", ["n", 200, 1]),
    day("2026-11-17", "bench", ["n", 98, 1]),
    day("2026-11-18", "squat", ["n", 210, 1]),
    day("2026-11-20", "bench", ["n", 104, 1]),
  ];
  it("starts a lift at the best of the week before, or else the last time", () => {
    expect(liftPoints(workouts, infos, "bench", from, true).map((p) => [p.date, p.score])).toEqual([
      ["2026-11-12", 100], ["2026-11-17", 98], ["2026-11-20", 104],
    ]);
    expect(liftPoints(workouts, infos, "squat", from, true).map((p) => p.score)).toEqual([200, 210]);
  });
  it("averages the growth of the lifts per training day", () => {
    const { points, lifts } = overallStrength(workouts, infos, from, [], true);
    expect(lifts).toHaveLength(2);
    expect(points.map((p) => p.date)).toEqual(["2026-11-15", "2026-11-17", "2026-11-18", "2026-11-20"]);
    expect(points[0]?.value).toBe(0);
    expect(points[3]?.value).toBeCloseTo((Math.sqrt(1.04 * 1.05) - 1) * 100, 6);
    expect(overallStrength(workouts, infos, from, ["Chest"], true).points.at(-1)?.value).toBeCloseTo(4, 6);
  });
  it("ranks the lifts of one week on what is trained most", () => {
    const more = [...workouts, day("2026-11-19", "pullup", ["n", null, 8])];
    expect(mainLifts(more, infos, [], from, true)[0]).toBe("bench");
    expect(mainLifts([...more, day("2026-11-01", "assisted", ["n", 20, 8])], infos, [], from, true)).not.toContain("assisted");
  });
  it("has no strength without an earlier workout to compare with", () => {
    expect(overallStrength([day("2026-11-17", "bench", ["n", 98, 1])], infos, from, [], true).points).toEqual([]);
    expect(liftPoints(workouts, infos, "pullup", from, true)).toEqual([]);
    const fresh = [day("2026-11-17", "bench", ["n", 98, 1]), day("2026-11-19", "bench", ["n", 99, 1]), day("2026-11-19", "bench", ["n", 97, 1])];
    expect(liftPoints(fresh, infos, "bench", from, true)).toEqual([{ date: "2026-11-19", score: 99, set: ["n", 99, 1] }]);
  });
  it("adds up the volume per day and of the week before", () => {
    const { points, before } = dailySeries(workouts, infos, [], "volume", "2026-11-22");
    expect(points.map((p) => p.value)).toEqual([0, 98, 210, 0, 104, 0, 0]);
    expect(before).toBe(195);
    expect(periodStart("1W", "2026-11-22")).toBe(from);
  });
});

describe("bodyweight, goals and periods", () => {
  it("averages 7 days so daily swings disappear", () => {
    const points = bodyweightSeries([["2026-12-03", 82], ["2026-12-01", 80], ["2026-12-10", 81]], null);
    expect(points.map((p) => p.average)).toEqual([80, 81, 81]);
  });
  it("measures progress from start to target in both directions", () => {
    expect(goalProgress(70, 100, 80)).toBeCloseTo(1 / 3);
    expect(goalProgress(90, 80, 85)).toBe(0.5);
    expect(goalProgress(70, 100, 60)).toBe(0);
    expect(goalProgress(70, 100, 120)).toBe(1);
  });
  it("finds the best est. 1RM of all time", () => {
    expect(bestOneRepMax([day("2026-01-01", "bench", ["n", 100, 1]), day("2026-02-01", "bench", ["n", 90, 1])], "bench")).toBe(100);
    expect(bestOneRepMax([], "bench")).toBeNull();
  });
  it("groups muscles and counts training days", () => {
    expect(muscleOf("lats")).toBe("Back");
    expect(muscleOf("full_body")).toBe("Other");
    const counts = exerciseCounts([day("2026-01-01", "bench", ["n", 1, 1]), day("2026-01-02", "bench", ["n", 1, 1]), day("2026-01-02", "squat", ["w", 1, 1])], infos);
    expect(counts).toEqual([{ id: "bench", title: "Bench Press (Barbell)", muscle: "Chest", sessions: 2 }]);
  });
  it("starts a period so that today is its last day", () => {
    expect(periodStart("4W", "2026-12-28")).toBe("2026-12-01");
    expect(periodStart("All", "2026-12-28")).toBeNull();
  });
});

describe("isRecord", () => {
  const before: LoggedSet[] = [["w", 200, 1], ["n", 100, 5], ["n", 60, 12]];
  it("is a new best in est. 1RM or in weight", () => {
    expect(isRecord("weight_reps", [["n", 100, 6]], before)).toBe(true);
    expect(isRecord("weight_reps", [["n", 102.5, 1]], before)).toBe(true);
    expect(isRecord("weight_reps", [["n", 100, 5]], before)).toBe(false);
    expect(isRecord("weight_reps", [["w", 150, 5]], before)).toBe(false);
  });
  it("is not the first time ever, and not for reps only", () => {
    expect(isRecord("weight_reps", [["n", 100, 5]], [])).toBe(false);
    expect(isRecord("reps_only", [["n", null, 30]], [["n", null, 10]])).toBe(false);
  });
});
