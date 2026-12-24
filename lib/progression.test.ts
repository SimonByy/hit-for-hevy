import { describe, expect, it } from "vitest";
import { buildTargetNote } from "@/lib/notes";
import {
  computeTargets,
  explain,
  roundToStep,
  type Ctx,
  type HistSet,
  type PlanSet,
  type Session,
  type SetTarget,
  type SetType,
} from "@/lib/progression";

const baseCtx: Ctx = {
  defaultRepRange: { min: 6, max: 10 },
  stepKg: 2.5,
  kind: "weight",
  choice: "none",
  badNightsInARow: 0,
};

const ctx = (over: Partial<Ctx> = {}): Ctx => ({ ...baseCtx, ...over });

const normalPlan: PlanSet[] = [{ type: "normal", repRange: { start: 6, end: 10 } }];

const set = (weightKg: number | null, reps: number | null, type: SetType = "normal"): HistSet => ({
  type,
  weightKg,
  reps,
});

// One day apart; day 1 is the oldest.
function session(day: number, sets: HistSet[], badNight = false): Session {
  return {
    workoutId: `w${day}`,
    startTime: new Date(Date.UTC(2026, 0, day, 10)).toISOString(),
    sets,
    badNight,
  };
}

// Single normal set per session at one weight; reps listed oldest first.
function singles(weightKg: number | null, repsOldestFirst: number[], badNights: boolean[] = []): Session[] {
  return repsOldestFirst.map((reps, i) => session(i + 1, [set(weightKg, reps)], badNights[i] ?? false));
}

describe("computeTargets: rule table (D13)", () => {
  it("86 kg: 7, 8, 7, 8, 4 -> basis 86 x 6 (averaged), target 86 x 7", () => {
    const [t] = computeTargets(normalPlan, singles(86, [7, 8, 7, 8, 4]), ctx());
    expect(t.basis).toEqual({ weightKg: 86, reps: 6 });
    expect(t.target).toEqual({ weightKg: 86, reps: 7 });
    expect(t.detail?.average).toBeCloseTo(6.33, 2);
    expect(t.detail?.lastReps).toBe(4);
    expect(t.reason).toBe("plus_one");
  });

  it("a custom rep range comes before the one of the routine and the default", () => {
    const custom = ctx({ customRepRange: { min: 5, max: 8 } });
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), custom);
    expect(t.target).toEqual({ weightKg: 88.5, reps: 5 });
    expect(explain(t, custom)).toContain("5-8");
    expect(computeTargets([{ type: "normal", repRange: null }], singles(86, [6, 7]), custom)[0].target).toEqual({ weightKg: 86, reps: 8 });
    // Back to the usual weight never goes over the top either.
    const back = [session(1, [set(66, 12)]), session(2, [set(66, 12)]), session(3, [set(66, 12)]), session(4, [set(59, 6)])];
    expect(computeTargets(normalPlan, back, custom)[0].target).toEqual({ weightKg: 66, reps: 8 });
  });

  it("86 kg: 6, 7, 8 -> basis 86 x 8, target 86 x 9", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx());
    expect(t.basis).toEqual({ weightKg: 86, reps: 8 });
    expect(t.target).toEqual({ weightKg: 86, reps: 9 });
    expect(t.detail?.average).toBeUndefined();
  });

  it("86 kg: 8, 9, 10 (step 2.5) -> basis 86 x 10, target 88.5 x 6 (top of range)", () => {
    const [t] = computeTargets(normalPlan, singles(86, [8, 9, 10]), ctx());
    expect(t.basis).toEqual({ weightKg: 86, reps: 10 });
    expect(t.target).toEqual({ weightKg: 88.5, reps: 6 });
    expect(t.reason).toBe("top_of_range");
  });

  it("86 kg: 6, 7, 8, two bad nights (badNightsInARow 2) -> basis 86 x 8, target 86 x 8", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx({ badNightsInARow: 2 }));
    expect(t.basis).toEqual({ weightKg: 86, reps: 8 });
    expect(t.target).toEqual({ weightKg: 86, reps: 8 });
    expect(t.reason).toBe("two_bad_nights");
  });

  it("the same reps three times in a row -> still one more rep", () => {
    const [t] = computeTargets(normalPlan, singles(86, [8, 8, 8]), ctx());
    expect(t.target).toEqual({ weightKg: 86, reps: 9 });
    expect(t.reason).toBe("plus_one");
  });

  it("first work target 86 kg, one warm-up -> warm-up target 42.5 x 5", () => {
    const plan: PlanSet[] = [
      { type: "warmup", repRange: null },
      { type: "normal", repRange: { start: 6, end: 10 } },
    ];
    const targets = computeTargets(plan, singles(86, [6, 7, 8]), ctx());
    expect(targets[1].target).toEqual({ weightKg: 86, reps: 9 });
    expect(targets[0].target).toEqual({ weightKg: 42.5, reps: 5 });
    expect(targets[0].label).toBe("Warm-up");
    expect(targets[0].reason).toBe("warmup");
  });

  it("86 kg: 6, 7, 8, last night 5h20 and the night before 5h40 (badNightsInARow 2) -> 86 x 8", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx({ badNightsInARow: 2 }));
    expect(t.target).toEqual({ weightKg: 86, reps: 8 });
  });

  it("86 kg: 6, 7, 8, one night of 5h20 (badNightsInARow 1) -> basis 86 x 8, target 86 x 9", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx({ badNightsInARow: 1 }));
    expect(t.basis).toEqual({ weightKg: 86, reps: 8 });
    expect(t.target).toEqual({ weightKg: 86, reps: 9 });
  });

  it("86 kg: 6, 7, 8, one night 4h30, choice match -> basis 86 x 8, target 86 x 8", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx({ badNightsInARow: 1, choice: "match" }));
    expect(t.target).toEqual({ weightKg: 86, reps: 8 });
    expect(t.reason).toBe("match_choice");
  });

  it("86 kg: 6, 7, 8, one night 4h30, choice train -> basis 86 x 8, target 86 x 9", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx({ badNightsInARow: 1, choice: "train" }));
    expect(t.basis).toEqual({ weightKg: 86, reps: 8 });
    expect(t.target).toEqual({ weightKg: 86, reps: 9 });
  });
});

describe("computeTargets: warm-ups", () => {
  it("two warm-ups -> 50% x 5 = 42.5 x 5 and 70% x 3 = 60 x 3", () => {
    const plan: PlanSet[] = [
      { type: "warmup", repRange: null },
      { type: "warmup", repRange: null },
      { type: "normal", repRange: { start: 6, end: 10 } },
    ];
    const t = computeTargets(plan, singles(86, [6, 7, 8]), ctx());
    expect(t[0].label).toBe("Warm-up 1");
    expect(t[0].target).toEqual({ weightKg: 42.5, reps: 5 });
    expect(t[1].label).toBe("Warm-up 2");
    expect(t[1].target).toEqual({ weightKg: 60, reps: 3 });
  });

  it("three warm-ups -> 40% x 6 = 35 x 6, 60% x 4 = 52.5 x 4, 80% x 2 = 70 x 2", () => {
    const plan: PlanSet[] = [
      { type: "warmup", repRange: null },
      { type: "warmup", repRange: null },
      { type: "warmup", repRange: null },
      { type: "normal", repRange: { start: 6, end: 10 } },
    ];
    const t = computeTargets(plan, singles(86, [6, 7, 8]), ctx());
    expect(t[0].target).toEqual({ weightKg: 35, reps: 6 });
    expect(t[1].target).toEqual({ weightKg: 52.5, reps: 4 });
    expect(t[2].target).toEqual({ weightKg: 70, reps: 2 });
  });

  it("four warm-ups -> the 4th gets no target (extra_warmup)", () => {
    const plan: PlanSet[] = [
      { type: "warmup", repRange: null },
      { type: "warmup", repRange: null },
      { type: "warmup", repRange: null },
      { type: "warmup", repRange: null },
      { type: "normal", repRange: { start: 6, end: 10 } },
    ];
    const t = computeTargets(plan, singles(86, [6, 7, 8]), ctx());
    expect(t[3].target).toBeNull();
    expect(t[3].reason).toBe("extra_warmup");
    expect(t[3].label).toBe("Warm-up 4");
  });

  it("warm-ups get no target when the first work set has no target", () => {
    const plan: PlanSet[] = [
      { type: "warmup", repRange: null },
      { type: "normal", repRange: { start: 6, end: 10 } },
    ];
    const t = computeTargets(plan, [], ctx());
    expect(t[0].target).toBeNull();
    expect(t[0].reason).toBe("no_history");
  });

  it("warm-ups get no target for a skipped exercise kind", () => {
    const plan: PlanSet[] = [{ type: "warmup", repRange: null }, ...normalPlan];
    const t = computeTargets(plan, singles(86, [6, 7, 8]), ctx({ kind: "skip" }));
    expect(t[0].target).toBeNull();
    expect(t[0].reason).toBe("skipped_kind");
  });
});

describe("the same exercise twice in a routine", () => {
  it("gives the second one its own sets from the history", () => {
    const history = [session(1, [set(100, 8), set(60, 12)])];
    expect(computeTargets(normalPlan, history, ctx())[0]?.basis).toEqual({ weightKg: 100, reps: 8 });
    expect(computeTargets(normalPlan, history, ctx(), { normal: 1 })[0]?.basis).toEqual({ weightKg: 60, reps: 12 });
    expect(computeTargets(normalPlan, history, ctx(), { normal: 2 })[0]?.target).toBeNull();
  });
});

describe("a failed set of 0 reps", () => {
  it("is skipped, so the set before it counts", () => {
    const history = [session(1, [set(100, 5)]), session(2, [set(102.5, 0)])];
    expect(computeTargets(normalPlan, history, ctx())[0]?.target).toEqual({ weightKg: 100, reps: 6 });
    expect(computeTargets(normalPlan, [session(1, [set(100, 0)])], ctx({ choice: "match" }))[0]?.target).toBeNull();
  });
});

describe("a bodyweight exercise last done without extra weight", () => {
  const plan: PlanSet[] = [{ type: "warmup", repRange: null }, ...normalPlan];
  const last = (reps: number) => [session(1, [set(10, 8)]), session(2, [set(0, reps)])];
  it("reads as reps, without a warm-up of 0 kg", () => {
    const [warmup, work] = computeTargets(plan, last(8), ctx());
    expect(warmup?.target).toBeNull();
    expect(work?.target).toEqual({ weightKg: 0, reps: 9 });
    expect(explain(work!, ctx())).toBe("You did 8 reps last time, so try one more rep.");
    expect(buildTargetNote([warmup!, work!], "kg")).toBe("Set 1: 🎯 9 reps");
  });
  it("adds weight again at the top of the range", () => {
    const [warmup, work] = computeTargets(plan, last(10), ctx());
    expect(work?.target).toEqual({ weightKg: 2.5, reps: 6 });
    expect(warmup?.target).toEqual({ weightKg: 2.5, reps: 5 });
  });
});

describe("computeTargets: failure and drop sets", () => {
  it("failure set with badNightsInARow 1 -> basis, bad_night_failure", () => {
    const plan: PlanSet[] = [{ type: "failure", repRange: { start: 6, end: 10 } }];
    const history = [
      session(1, [set(86, 6, "failure")]),
      session(2, [set(86, 7, "failure")]),
      session(3, [set(86, 8, "failure")]),
    ];
    const [t] = computeTargets(plan, history, ctx({ badNightsInARow: 1 }));
    expect(t.basis).toEqual({ weightKg: 86, reps: 8 });
    expect(t.target).toEqual({ weightKg: 86, reps: 8 });
    expect(t.reason).toBe("bad_night_failure");
    expect(t.label).toBe("Failure");
  });

  it("failure set with choice train and 2 bad nights -> +1 rep", () => {
    const plan: PlanSet[] = [{ type: "failure", repRange: { start: 6, end: 10 } }];
    const history = [
      session(1, [set(86, 6, "failure")]),
      session(2, [set(86, 7, "failure")]),
      session(3, [set(86, 8, "failure")]),
    ];
    const [t] = computeTargets(plan, history, ctx({ badNightsInARow: 2, choice: "train" }));
    expect(t.target).toEqual({ weightKg: 86, reps: 9 });
    expect(t.reason).toBe("plus_one");
  });

  it("drop set after failure (target 80 x 9, drop history 60 x 10) -> 60 x 11", () => {
    const plan: PlanSet[] = [
      { type: "failure", repRange: { start: 6, end: 10 } },
      { type: "dropset", repRange: null },
    ];
    const history = [
      session(1, [set(80, 6, "failure"), set(60, 10, "dropset")]),
      session(2, [set(80, 7, "failure"), set(60, 10, "dropset")]),
      session(3, [set(80, 8, "failure"), set(60, 10, "dropset")]),
    ];
    const t = computeTargets(plan, history, ctx());
    expect(t[0].target).toEqual({ weightKg: 80, reps: 9 });
    expect(t[1].target).toEqual({ weightKg: 60, reps: 11 });
    expect(t[1].reason).toBe("drop");
    expect(t[1].label).toBe("Drop");
  });

  it("drop set with choice match -> basis", () => {
    const plan: PlanSet[] = [
      { type: "failure", repRange: { start: 6, end: 10 } },
      { type: "dropset", repRange: null },
    ];
    const history = [
      session(1, [set(80, 6, "failure"), set(60, 10, "dropset")]),
      session(2, [set(80, 7, "failure"), set(60, 10, "dropset")]),
      session(3, [set(80, 8, "failure"), set(60, 10, "dropset")]),
    ];
    const t = computeTargets(plan, history, ctx({ choice: "match" }));
    expect(t[1].target).toEqual({ weightKg: 60, reps: 10 });
    expect(t[1].reason).toBe("match_choice");
  });

  it("drop set without its own history -> no_history", () => {
    const plan: PlanSet[] = [
      { type: "failure", repRange: { start: 6, end: 10 } },
      { type: "dropset", repRange: null },
    ];
    const history = [session(1, [set(80, 8, "failure")])];
    const t = computeTargets(plan, history, ctx());
    expect(t[1].target).toBeNull();
    expect(t[1].reason).toBe("no_history");
  });
});

describe("computeTargets: edge cases", () => {
  it("no history -> target null, basis null, no_history", () => {
    const [t] = computeTargets(normalPlan, [], ctx());
    expect(t.basis).toBeNull();
    expect(t.target).toBeNull();
    expect(t.reason).toBe("no_history");
  });

  it("kind skip -> every set target null, skipped_kind", () => {
    const plan: PlanSet[] = [
      { type: "warmup", repRange: null },
      { type: "normal", repRange: { start: 6, end: 10 } },
    ];
    const t = computeTargets(plan, singles(86, [6, 7, 8]), ctx({ kind: "skip" }));
    for (const x of t) {
      expect(x.target).toBeNull();
      expect(x.reason).toBe("skipped_kind");
    }
  });

  it("kind reps: 10, 11, 12 reps -> 13 reps, no weight", () => {
    const history = singles(null, [10, 11, 12]);
    const [t] = computeTargets(normalPlan, history, ctx({ kind: "reps" }));
    expect(t.target).toEqual({ weightKg: null, reps: 13 });
  });

  it("kind reps: above the range max still only +1 rep, no weight added (9, 10, 11 -> 12 reps)", () => {
    const history = singles(null, [9, 10, 11]);
    const [t] = computeTargets(normalPlan, history, ctx({ kind: "reps" }));
    expect(t.target).toEqual({ weightKg: null, reps: 12 });
    expect(t.reason).toBe("plus_one");
  });

  it("second normal plan set matches the second normal set in history", () => {
    const plan: PlanSet[] = [
      { type: "normal", repRange: { start: 6, end: 10 } },
      { type: "normal", repRange: { start: 6, end: 10 } },
    ];
    const history = [
      session(1, [set(86, 6), set(80, 5)]),
      session(2, [set(86, 7), set(80, 6)]),
      session(3, [set(86, 8), set(80, 7)]),
    ];
    const t = computeTargets(plan, history, ctx());
    expect(t[0].label).toBe("Set 1");
    expect(t[0].target).toEqual({ weightKg: 86, reps: 9 });
    expect(t[1].label).toBe("Set 2");
    expect(t[1].basis).toEqual({ weightKg: 80, reps: 7 });
    expect(t[1].target).toEqual({ weightKg: 80, reps: 8 });
  });

  it("history passed newest-first gives the same result", () => {
    const oldestFirst = singles(86, [6, 7, 8]);
    const newestFirst = [...oldestFirst].reverse();
    const a = computeTargets(normalPlan, oldestFirst, ctx());
    const b = computeTargets(normalPlan, newestFirst, ctx());
    expect(b).toEqual(a);
    expect(b[0].target).toEqual({ weightKg: 86, reps: 9 });
  });
});

describe("roundToStep", () => {
  it("43 with step 2.5 -> 42.5", () => {
    expect(roundToStep(43, 2.5)).toBe(42.5);
  });

  it("43.75 with step 2.5 -> 45 (tie rounds up)", () => {
    expect(roundToStep(43.75, 2.5)).toBe(45);
  });

  it("88.5 with step 2.5 -> 87.5 (nearest multiple; 88.5 is off the 2.5 grid)", () => {
    expect(roundToStep(88.5, 2.5)).toBe(87.5);
  });
});

describe("explain", () => {
  it("plus_one: names the last set and asks for one more rep", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx());
    expect(explain(t, ctx())).toBe("You did 86 × 8 last time, so try one more rep.");
  });

  it("top_of_range: names the range, the step and the reset", () => {
    const [t] = computeTargets(normalPlan, singles(86, [8, 9, 10]), ctx());
    expect(explain(t, ctx())).toBe(
      "You reached the top of your 6-10 range, so add 2.5 kg and start again at 6 reps.",
    );
  });

  it("averaged basis: mentions the last session and the average", () => {
    const [t] = computeTargets(normalPlan, singles(86, [7, 8, 7, 8, 4]), ctx());
    expect(explain(t, ctx())).toBe(
      "Your last session (4) was well below your recent average (6.3), so the base is 6, and you try 7.",
    );
  });

  it("no_history: says there is no history yet", () => {
    const [t] = computeTargets(normalPlan, [], ctx());
    expect(explain(t, ctx())).toBe("No history for this set yet.");
  });

  it("skipped_kind: says timed, distance and assisted exercises get no targets", () => {
    const [t] = computeTargets(normalPlan, singles(86, [6, 7, 8]), ctx({ kind: "skip" }));
    expect(explain(t, ctx({ kind: "skip" }))).toBe("Timed, distance and assisted exercises don't get targets.");
  });
});

describe("explain uses the routine's own rep range", () => {
  it("mentions 8-12 when the routine set has that range", () => {
    const sessions = [8, 9, 12].map((reps, i) => ({
      workoutId: `w${i}`,
      startTime: `2026-12-0${i + 1}T10:00:00Z`,
      badNight: false,
      sets: [{ type: "normal" as const, weightKg: 50, reps }],
    }));
    const ctx = { defaultRepRange: { min: 6, max: 10 }, stepKg: 2.5, kind: "weight" as const, choice: "none" as const, badNightsInARow: 0 };
    const [t] = computeTargets([{ type: "normal", repRange: { start: 8, end: 12 } }], sessions, ctx);
    expect(t.target).toEqual({ weightKg: 52.5, reps: 8 });
    expect(explain(t, ctx)).toContain("8-12");
  });
});

describe("one lighter session", () => {
  const range = { defaultRepRange: { min: 6, max: 9 } };
  const next = (sets: [number, number][], over: Partial<Ctx> = {}, days = sets.map((_, i) => i * 4 + 1)) =>
    computeTargets([{ type: "normal", repRange: null }], sets.map(([kg, reps], i) => session(days[i] as number, [set(kg, reps)])), ctx({ ...range, ...over }))[0] as SetTarget;
  const goal = (...args: Parameters<typeof next>) => Object.values(next(...args).target ?? {});

  it("goes back to the usual weight with its average reps", () => {
    const t = next([[59, 8], [66, 7], [66, 4], [59, 9]]);
    expect(t.target).toEqual({ weightKg: 66, reps: 6 });
    expect(t.basis).toEqual({ weightKg: 59, reps: 9 });
    expect(t.reason).toBe("one_off");
    expect(explain(t, ctx(range))).toBe("Last time (59 × 9) was lighter than usual. One session doesn't change your level, so go back to 66 × 6.");
  });
  it("takes lighter twice in a row as the new level", () => {
    expect(goal([[66, 7], [66, 7], [59, 8], [59, 8]])).toEqual([59, 9]);
  });
  it("goes on from the usual weight once that was done again", () => {
    expect(goal([[66, 7], [66, 4], [59, 9], [66, 7]])).toEqual([66, 8]);
  });
  it("lets more weight count at once, also after that one time", () => {
    expect(goal([[59, 8], [59, 9], [66, 6]])).toEqual([66, 7]);
    // 66 was the exception here, so 59 is the usual weight.
    expect(goal([[59, 8], [59, 8], [66, 4], [59, 8]])).toEqual([59, 9]);
  });
  it("needs enough sessions, and a recent one", () => {
    expect(goal([[66, 7], [59, 8]])).toEqual([59, 9]);
    expect(goal([[66, 7], [66, 7], [66, 7], [59, 8]], {}, [1, 5, 9, 31])).toEqual([59, 9]);
    expect(goal([[66, 7], [66, 7], [66, 7], [59, 8]], {}, [1, 5, 9, 30])).toEqual([66, 7]);
  });
  it("never asks for more reps than the range", () => {
    expect(goal([[66, 14], [66, 14], [66, 14], [59, 8]])).toEqual([66, 9]);
  });
  it("still matches last time after a rough night, and ignores it for bodyweight", () => {
    const sets: [number, number][] = [[66, 7], [66, 7], [66, 7], [59, 8]];
    expect(goal(sets, { choice: "match" })).toEqual([59, 8]);
    expect(goal(sets, { choice: "train", badNightsInARow: 2 })).toEqual([66, 7]);
    expect(goal(sets, { kind: "reps" })).toEqual([59, 9]);
  });
});

describe("back after a break", () => {
  const plan: PlanSet[] = [{ type: "normal", repRange: null }];
  const next = (rows: [number, number | null, number][], over: Partial<Ctx> = {}, eased = true) =>
    computeTargets(plan, rows.map(([day, kg, reps], i) => ({ ...session(day, [set(kg, reps)]), eased: eased && i === rows.length - 1 })), ctx(over))[0] as SetTarget;

  it("eases about 10%, on a whole weight step, with the same reps", () => {
    const t = next([[1, 100, 8]], { choice: "ease", layoffDays: 18 });
    expect(t.target).toEqual({ weightKg: 90, reps: 8 });
    expect(t.reason).toBe("ease");
    expect(explain(t, ctx({ layoffDays: 18 }))).toContain("10% easier");
  });
  it("eases about 20% from six weeks on", () => {
    expect(next([[1, 100, 8]], { choice: "ease", layoffDays: 42 }).target).toEqual({ weightKg: 80, reps: 8 });
  });
  it("takes reps off when a weight step is too big, or without weight", () => {
    expect(next([[1, 8, 10]], { choice: "ease", layoffDays: 18, stepKg: 2 }).target).toEqual({ weightKg: 8, reps: 9 });
    expect(next([[1, null, 12]], { choice: "ease", layoffDays: 18, kind: "reps" }).target).toEqual({ weightKg: null, reps: 10 });
    expect(next([[1, null, 1]], { choice: "ease", layoffDays: 50, kind: "reps" }).target).toEqual({ weightKg: null, reps: 1 });
  });
  it("goes back to the old level the time after", () => {
    const t = next([[1, 100, 7], [5, 100, 8], [23, 90, 8]]);
    expect(t.target).toEqual({ weightKg: 100, reps: 8 });
    expect(t.reason).toBe("after_break");
    expect(explain(t, ctx())).toBe("You took it easier after your break, so go back to 100 × 8.");
    expect(next([[1, null, 12], [20, null, 10]], { kind: "reps" }).target).toEqual({ weightKg: null, reps: 12 });
  });
  it("then goes on as always", () => {
    expect(next([[5, 100, 8], [23, 90, 8], [27, 100, 8]]).target).toEqual({ weightKg: 100, reps: 9 });
  });
  it("does not jump back after a long break, a missed easy target, or without an eased day", () => {
    expect(next([[1, 100, 8], [50, 80, 8]]).target).toEqual({ weightKg: 80, reps: 9 });
    expect(next([[1, 100, 8], [20, 90, 6]]).target).toEqual({ weightKg: 90, reps: 7 });
    expect(next([[1, 100, 8], [20, 70, 8]]).target).toEqual({ weightKg: 70, reps: 9 });
    expect(next([[1, 100, 8], [20, 90, 8]], {}, false).target).toEqual({ weightKg: 90, reps: 9 });
  });
  it("gives a drop set no extra rep", () => {
    const both: PlanSet[] = [...plan, { type: "dropset", repRange: null }];
    const out = computeTargets(both, [session(1, [set(100, 8), set(75, 10, "dropset")])], ctx({ choice: "ease", layoffDays: 18 }));
    expect(out[1]?.target).toEqual({ weightKg: 67.5, reps: 10 });
  });
});
