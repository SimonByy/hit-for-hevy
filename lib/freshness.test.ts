import { describe, expect, it } from "vitest";
import { BODY_MUSCLE_KEYS, bodyState, freshFrom, hoursUntilFresh, percentFresh, pointsAfter, statusOf, type TimedWorkout } from "@/lib/freshness";
import type { ExerciseInfos, LoggedSet } from "@/lib/stats";

const NOW = Date.parse("2026-12-27T12:00:00Z");
const infos: ExerciseInfos = {
  bench: { title: "Bench Press", type: "weight_reps", muscle: "chest", secondaryMuscles: ["triceps", "shoulders"] },
  fly: { title: "Chest Fly", type: "weight_reps", muscle: "chest", secondaryMuscles: [] },
  run: { title: "Running", type: "distance_duration", muscle: "cardio", secondaryMuscles: ["quadriceps"] },
  odd: { title: "Sled", type: "weight_reps", muscle: "other", secondaryMuscles: ["quadriceps"] },
  burpee: { title: "Burpee", type: "reps_only", muscle: "full_body", secondaryMuscles: ["chest", "cardio"] },
  neck: { title: "Neck Curl", type: "weight_reps", muscle: "neck", secondaryMuscles: [] },
  old: { title: "Not filled in yet", type: "weight_reps", muscle: "lats", secondaryMuscles: null },
  twice: { title: "Same muscle twice", type: "weight_reps", muscle: "glutes", secondaryMuscles: ["glutes"] },
};
const sets = (count: number, kind: LoggedSet[0] = "n") => Array.from({ length: count }, () => [kind, 80, 8] as const);
const workout = (hoursAgo: number, ...exercises: [string, LoggedSet[]][]): TimedWorkout => {
  const startedAt = new Date(NOW - hoursAgo * 3_600_000).toISOString();
  return { startedAt, date: startedAt.slice(0, 10), title: "W", exercises: exercises.map(([id, list]) => ({ id, title: infos[id]?.title ?? id, sets: list })) };
};
const state = (...workouts: TimedWorkout[]) => bodyState(workouts, infos, NOW);

describe("time until fresh", () => {
  it("is 16 h after 1 set, 32 h after 2 and about 41 h after 3", () => {
    expect(state(workout(0, ["fly", sets(1)])).muscles.chest.hoursUntilFresh).toBe(16);
    expect(state(workout(0, ["fly", sets(2)])).muscles.chest.hoursUntilFresh).toBe(32);
    expect(state(workout(0, ["fly", sets(3)])).muscles.chest.hoursUntilFresh).toBeCloseTo(41.36, 2);
  });
  it("is about 57 h after 6 sets, as the page says", () => {
    expect(Math.round(hoursUntilFresh(6))).toBe(57);
  });
  it("is really when the muscle turns fresh", () => {
    for (const points of [0.6, 1, 2.5, 6, 20]) {
      const hours = hoursUntilFresh(points);
      expect(statusOf(pointsAfter(points, hours - 0.01))).toBe("almost");
      expect(statusOf(pointsAfter(points, hours + 0.01))).toBe("fresh");
    }
  });
});

describe("freshFrom", () => {
  const from = (hours: number, now = NOW, zone = "Europe/Brussels") => freshFrom(hours, now, zone);
  it("names the day and the time in the time zone of the user", () => {
    expect(from(0)).toBe("Fresh now");
    expect(from(3)).toBe("Fresh from today 16:00");
    expect(from(19)).toBe("Fresh from tomorrow 08:00");
    expect(from(57.4)).toBe("Fresh from Tue 29 Dec 23:00");
    expect(from(11)).toBe("Fresh from tomorrow 00:00");
  });
  it("is a whole hour on the clock in half-hour time zones too", () => {
    // 12:00 UTC is 17:30 in India and 17:45 in Nepal.
    expect(from(0.4, NOW, "Asia/Kolkata")).toBe("Fresh from today 18:00");
    expect(from(0.6, NOW, "Asia/Kolkata")).toBe("Fresh from today 19:00");
    expect(from(0.2, NOW, "Asia/Kathmandu")).toBe("Fresh from today 18:00");
  });
  it("rounds up to the hour, also when summer time starts", () => {
    expect(from(0.01)).toBe("Fresh from today 14:00");
    expect(from(16, Date.parse("2027-03-27T16:00:00Z"))).toBe("Fresh from tomorrow 10:00");
  });
});

describe("limits", () => {
  it("are over 1 for not ready, and under 0.5 for fresh", () => {
    expect([1.01, 1, 0.5, 0.49, 0].map(statusOf)).toEqual(["not_ready", "almost", "almost", "fresh", "fresh"]);
  });
  it("give 100% without work and half for every point", () => {
    expect([0, 1, 2].map(percentFresh)).toEqual([100, 50, 25]);
  });
});

describe("bodyState", () => {
  it("is all fresh without workouts", () => {
    const { muscles, notCounted } = state();
    expect(Object.keys(muscles)).toEqual(BODY_MUSCLE_KEYS);
    expect(BODY_MUSCLE_KEYS).toHaveLength(16);
    for (const muscle of Object.values(muscles)) expect(muscle).toEqual({ points: 0, status: "fresh", percent: 100, hoursUntilFresh: 0, loads: [] });
    expect(notCounted).toEqual([]);
  });
  it("does not count warm-ups, but drop sets and sets to failure", () => {
    const { muscles, notCounted } = state(workout(0, ["bench", sets(4, "w")], ["odd", sets(2, "w")]));
    expect([muscles.chest.points, muscles.chest.loads, notCounted]).toEqual([0, [], []]);
    expect(state(workout(0, ["fly", [...sets(1, "w"), ...sets(1, "d"), ...sets(1, "f")]])).muscles.chest.points).toBe(2);
  });
  it("gives assisting muscles half", () => {
    const { muscles } = state(workout(0, ["bench", sets(4)]));
    expect([muscles.chest.points, muscles.triceps.points, muscles.shoulders.points, muscles.lats.points]).toEqual([4, 2, 2, 0]);
    expect([muscles.chest.loads[0]?.direct, muscles.triceps.loads[0]?.direct]).toEqual([true, false]);
  });
  it("adds workouts up, heaviest first", () => {
    const { muscles } = state(workout(32, ["bench", sets(4)]), workout(16, ["fly", sets(4)], ["bench", sets(1)]));
    expect(muscles.chest.points).toBeCloseTo(1 + 2 + 0.5, 10);
    expect(muscles.chest.loads.map((load) => [load.id, load.sets, load.points])).toEqual([["fly", 4, 2], ["bench", 4, 1], ["bench", 1, 0.5]]);
  });
  it("takes the same exercise twice in a workout together", () => {
    expect(state(workout(0, ["fly", sets(2)], ["fly", sets(1)])).muscles.chest.loads).toMatchObject([{ sets: 3, points: 3 }]);
  });
  it("looks back 7 days, and not ahead", () => {
    expect(state(workout(168, ["fly", sets(5)])).muscles.chest.loads).toHaveLength(1);
    expect(state(workout(168.1, ["fly", sets(5)]), workout(-1, ["fly", sets(5)])).muscles.chest.loads).toHaveLength(0);
  });
  it("leaves cardio out, and lists what cannot be counted", () => {
    const { muscles, notCounted } = state(workout(5, ["run", sets(1)], ["odd", sets(3)], ["neck", sets(2)], ["unknown", sets(1)]));
    expect(muscles.quadriceps.points).toBe(0);
    expect(notCounted.map((line) => [line.id, line.sets])).toEqual([["odd", 3], ["neck", 2], ["unknown", 1]]);
  });
  it("counts the assisting muscles of a full body exercise", () => {
    const { muscles, notCounted } = state(workout(0, ["burpee", sets(2)]));
    expect([muscles.chest.points, muscles.chest.loads[0]?.direct, notCounted.length]).toEqual([1, false, 0]);
  });
  it("counts a muscle once, and the main muscle alone while the rest is not known", () => {
    const { muscles } = state(workout(0, ["twice", sets(1)], ["old", sets(2)]));
    expect([muscles.glutes.points, muscles.lats.points]).toEqual([1, 2]);
  });
});
