import { describe, expect, it } from "vitest";
import { daysToTarget, goalPace, paceText } from "@/lib/goal-pace";
import { addDays } from "@/lib/schedule";
import type { ProgressData } from "@/lib/workouts-server";

// A Wednesday.
const TODAY = "2026-12-23";
const weekly = (values: number[], daysAgo = 2) => values.map((value, i) => ({ date: addDays(TODAY, -daysAgo - (values.length - 1 - i) * 7), value }));
const min = { points: 4, days: 21 };

describe("daysToTarget", () => {
  it("follows the straight line through the last weeks", () => {
    // 1 kg a week: 10 kg takes 70 days.
    expect(daysToTarget(weekly([90, 91, 92, 93, 94]), 94, 104, TODAY, min)).toBe(70);
    expect(daysToTarget(weekly([84, 83.5, 83, 82.5]), 82.5, 80, TODAY, min)).toBe(35);
  });
  it("says nothing without a pace towards the target", () => {
    expect(daysToTarget(weekly([94, 93, 92, 91]), 91, 100, TODAY, min)).toBeNull();
    expect(daysToTarget(weekly([90, 90, 90, 90]), 90, 100, TODAY, min)).toBeNull();
    expect(daysToTarget(weekly([90, 90.01, 90.02, 90.03]), 90, 140, TODAY, min)).toBeNull();
    expect(daysToTarget(weekly([90, 91, 92]), 92, 100, TODAY, min)).toBeNull();
    expect(daysToTarget(weekly([90, 91, 92, 93], 40), 93, 100, TODAY, min)).toBeNull();
    expect(daysToTarget([], 90, 100, TODAY, min)).toBeNull();
  });
});

describe("paceText", () => {
  it("uses weeks when it is close and a month when it is not", () => {
    expect(paceText(3, TODAY)).toBe("in about 1 week");
    expect(paceText(35, TODAY)).toBe("in about 5 weeks");
    expect(paceText(80, TODAY)).toBe("around March 2027");
  });
});

describe("goalPace", () => {
  const data = {
    today: TODAY,
    exercises: { a: { title: "A", type: "weight_reps", muscle: "chest" } },
    workouts: [...weekly([90, 91, 92, 93, 94], 9), { date: TODAY, value: 60 }].map(({ date, value }) => ({ date, title: "", exercises: [{ id: "a", title: "A", sets: [["n", value, 1]] }] })),
    bodyweight: [[addDays(TODAY, -21), 82], [addDays(TODAY, -10), 81], [addDays(TODAY, -1), 80]],
  } as unknown as ProgressData;
  it("works for a lift, without the running week, and for bodyweight", () => {
    expect(goalPace({ kind: "strength", templateId: "a", targetKg: 98 }, 94, data)).toBe("in about 4 weeks");
    expect(goalPace({ kind: "bodyweight", templateId: null, targetKg: 78 }, 80, data)).toMatch(/^in about \d weeks$/);
    expect(goalPace({ kind: "bodyweight", templateId: null, targetKg: 90 }, 80, data)).toBeNull();
    expect(goalPace({ kind: "strength", templateId: "a", targetKg: 98 }, null, data)).toBeNull();
  });
});
