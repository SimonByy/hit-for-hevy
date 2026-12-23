import { describe, expect, it } from "vitest";
import { applySetEdits, SetEditError } from "@/lib/edits";
import { buildTargetNote } from "@/lib/notes";
import type { SetTarget } from "@/lib/progression";
import type { ExerciseTargets } from "@/lib/targets-server";

function set(label: string, weightKg: number | null, reps: number): SetTarget {
  return {
    type: "normal",
    label,
    basis: { weightKg, reps: reps - 1 },
    target: { weightKg, reps },
    reason: "plus_one",
  };
}

function exercise(kind: ExerciseTargets["kind"], targets: SetTarget[]): ExerciseTargets {
  return { index: 0, title: "Lift", templateId: "T", kind, stepKg: 2.5, customReps: null, defaultReps: { min: 6, max: 10 }, targets, explanation: "", note: buildTargetNote(targets, "kg") };
}

const routine = () => [
  exercise("weight", [set("Set 1", 86, 9), set("Set 2", 86, 8)]),
  exercise("reps", [set("Set 1", null, 12)]),
  exercise("skip", []),
];

describe("applySetEdits", () => {
  it("returns the targets untouched without edits", () => {
    const before = routine();
    expect(applySetEdits(before, [], "kg")).toBe(before);
  });

  it("skips a warm-up the user now picks alone, and keeps the other changes", () => {
    const before = [exercise("weight", [{ ...set("Warm-up", 40, 5), type: "warmup", target: null, reason: "own_warmup" }, set("Set 1", 86, 9)])];
    const after = applySetEdits(before, [{ exercise: 0, set: 0, weightKg: 50, reps: 5 }, { exercise: 0, set: 1, weightKg: 90, reps: 6 }], "kg");
    expect(after[0]?.note).toBe("Set 1: 🎯 90 x 6");
  });

  it("puts the user's numbers in and rebuilds only that note", () => {
    const before = routine();
    const after = applySetEdits(before, [{ exercise: 0, set: 1, weightKg: 80, reps: 10 }], "kg");
    expect(after[0]?.targets[1]).toMatchObject({ target: { weightKg: 80, reps: 10 }, edited: true });
    expect(after[0]?.targets[0]?.edited).toBeUndefined();
    expect(after[0]?.note).toBe(buildTargetNote(after[0]!.targets, "kg"));
    expect(after[0]?.note).not.toBe(before[0]?.note);
    expect(after[1]?.note).toBe(before[1]?.note);
    // The input is not changed.
    expect(before[0]?.targets[1]?.target).toEqual({ weightKg: 86, reps: 8 });
  });

  it("takes reps only for bodyweight", () => {
    const after = applySetEdits(routine(), [{ exercise: 1, set: 0, weightKg: null, reps: 15 }], "kg");
    expect(after[1]?.targets[0]?.target).toEqual({ weightKg: null, reps: 15 });
    expect(() => applySetEdits(routine(), [{ exercise: 1, set: 0, weightKg: 10, reps: 15 }], "kg")).toThrow(SetEditError);
  });

  it("refuses sets that do not exist, missing weights and timed exercises", () => {
    expect(() => applySetEdits(routine(), [{ exercise: 0, set: 5, weightKg: 80, reps: 8 }], "kg")).toThrow(SetEditError);
    expect(() => applySetEdits(routine(), [{ exercise: 9, set: 0, weightKg: 80, reps: 8 }], "kg")).toThrow(SetEditError);
    expect(() => applySetEdits(routine(), [{ exercise: 0, set: 0, weightKg: null, reps: 8 }], "kg")).toThrow(SetEditError);
    expect(() => applySetEdits(routine(), [{ exercise: 2, set: 0, weightKg: null, reps: 8 }], "kg")).toThrow(SetEditError);
  });
});
