import { describe, expect, it } from "vitest";
import { compareWithTargets, isHit, summaryOf } from "@/lib/hits";
import type { LoggedSet } from "@/lib/stats";
import type { ExerciseTargets } from "@/lib/targets-server";

const target = (type: "warmup" | "normal" | "failure", weightKg: number | null, reps: number | null) => ({
  type,
  label: "",
  basis: null,
  target: reps === null ? null : { weightKg, reps },
  reason: "plus_one" as const,
});
const planned = (templateId: string, ...targets: ReturnType<typeof target>[]) => ({ templateId, targets }) as unknown as ExerciseTargets;
const n = (kg: number | null, reps: number | null): LoggedSet => ["n", kg, reps];

describe("isHit", () => {
  it("needs the weight and the reps", () => {
    expect(isHit(n(86, 7), { weightKg: 86, reps: 7 })).toBe(true);
    expect(isHit(n(86, 9), { weightKg: 86, reps: 7 })).toBe(true);
    expect(isHit(n(86, 6), { weightKg: 86, reps: 7 })).toBe(false);
    expect(isHit(n(84, 12), { weightKg: 86, reps: 7 })).toBe(false);
    expect(isHit(n(86, 0), { weightKg: 86, reps: 7 })).toBe(false);
  });
  it("counts more weight, also with fewer reps", () => {
    expect(isHit(n(93, 4), { weightKg: 86, reps: 10 })).toBe(true);
    expect(isHit(n(93, 0), { weightKg: 86, reps: 10 })).toBe(false);
    expect(isHit(n(5, 6), { weightKg: null, reps: 9 })).toBe(true);
  });
  it("works for reps only and for rounded pounds", () => {
    expect(isHit(n(null, 12), { weightKg: null, reps: 12 })).toBe(true);
    expect(isHit(n(null, 12), { weightKg: 0, reps: 12 })).toBe(true);
    expect(isHit(n(null, 11), { weightKg: null, reps: 12 })).toBe(false);
    expect(isHit(n(63.49, 5), { weightKg: 63.503, reps: 5 })).toBe(true);
    expect(isHit(n(63.52, 4), { weightKg: 63.503, reps: 5 })).toBe(false);
  });
});

describe("compareWithTargets", () => {
  it("compares work sets by their place and leaves warm-ups out", () => {
    const hits = compareWithTargets(
      [{ id: "a", title: "Squat", sets: [["w", 60, 5], n(100, 8), ["f", 100, 5], n(80, 10)] }],
      [planned("a", target("warmup", 50, 5), target("normal", 100, 8), target("normal", 100, 7))],
    );
    expect(hits.exercises[0]?.sets.map((set) => set.hit)).toEqual([true, false, null]);
    expect([hits.hit, hits.total]).toEqual([1, 2]);
  });
  it("gives the same exercise twice its own targets, and ignores what was not done", () => {
    const hits = compareWithTargets(
      [{ id: "a", title: "A", sets: [n(100, 8)] }, { id: "x", title: "Extra", sets: [n(10, 10)] }, { id: "a", title: "A", sets: [n(60, 12)] }],
      [planned("a", target("normal", 100, 8), target("normal", 100, 8)), planned("b", target("normal", 5, 5)), planned("a", target("normal", 62.5, 6))],
    );
    expect(hits.exercises.map((exercise) => exercise.sets.map((set) => set.hit))).toEqual([[true], [null], [false]]);
    expect([hits.hit, hits.total]).toEqual([1, 2]);
  });
  it("lists timed exercises by name only and shows the rest without targets", () => {
    const hits = compareWithTargets([{ id: "p", title: "Plank", sets: [n(null, null)] }, { id: "a", title: "A", sets: [n(50, 5)] }], []);
    expect(hits).toEqual({
      exercises: [{ title: "Plank", sets: [], pr: false }, { title: "A", sets: [{ set: n(50, 5), hit: null }], pr: false }],
      hit: 0,
      held: 0,
      prs: 0,
      total: 0,
    });
  });
});

describe("held sets and PRs", () => {
  const step = (basis: [number, number], goal: [number, number], detail?: object) => ({
    ...target("normal", goal[0], goal[1]),
    basis: { weightKg: basis[0], reps: basis[1] },
    detail,
  });
  const marks = (sets: LoggedSet[], ...targets: ReturnType<typeof step>[]) =>
    compareWithTargets([{ id: "a", title: "A", sets }], [planned("a", ...(targets as never[]))]).exercises[0]?.sets.map((set) => (set.hit ? "hit" : set.held ? "held" : "less"));

  it("tells as good as last time from less", () => {
    const goal = step([66, 7], [66, 8]);
    expect(marks([n(66, 8), n(66, 7), n(66, 6)], goal, goal, goal)).toEqual(["hit", "held", "less"]);
  });
  it("compares with what was really done last time, not with the average", () => {
    expect(marks([n(86, 4)], step([86, 6], [86, 7], { average: 6.3, lastReps: 4 }))).toEqual(["held"]);
  });
  it("counts a PR once per exercise, also when it was done twice", () => {
    const sets = [n(100, 5)];
    const hits = compareWithTargets([{ id: "a", title: "A", sets }, { id: "a", title: "A", sets }, { id: "b", title: "B", sets }], [], new Set(["a"]));
    expect([hits.prs, ...hits.exercises.map((exercise) => exercise.pr)]).toEqual([1, true, false, false]);
  });
});

describe("summaryOf", () => {
  const say = (prs: number, hit: number, held: number) => Object.values(summaryOf({ prs, hit, held }));
  it("starts with the best news", () => {
    expect(say(3, 5, 5)).toEqual(["3 PRs", "5 targets hit, 5 matched last time"]);
    expect(say(1, 1, 0)).toEqual(["1 PR", "1 target hit"]);
    expect(say(0, 5, 2)).toEqual(["5 targets hit", "2 matched last time"]);
    expect(say(0, 0, 4)).toEqual(["4 sets matched last time", null]);
    expect(say(0, 0, 1)).toEqual(["1 set matched last time", null]);
    expect(say(0, 0, 0)).toEqual([null, null]);
  });
});
