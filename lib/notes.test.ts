import { describe, expect, it } from "vitest";
import type { SetTarget } from "@/lib/progression";
import {
  TARGET_MARK,
  buildTargetNote,
  formatLine,
  formatWeight,
  mergePinnedNotes,
  stripTargets,
} from "@/lib/notes";

const warmup: SetTarget = {
  type: "warmup",
  label: "Warm-up",
  basis: { weightKg: 40, reps: 5 },
  target: { weightKg: 42.5, reps: 5 },
  reason: "warmup",
};
const set1: SetTarget = {
  type: "normal",
  label: "Set 1",
  basis: { weightKg: 86, reps: 6 },
  target: { weightKg: 86, reps: 7 },
  reason: "plus_one",
};
const set2: SetTarget = { ...set1, label: "Set 2" };
const failure: SetTarget = {
  type: "failure",
  label: "Failure",
  basis: { weightKg: 80, reps: 8 },
  target: { weightKg: 80, reps: 9 },
  reason: "plus_one",
};
const drop: SetTarget = {
  type: "dropset",
  label: "Drop",
  basis: { weightKg: 60, reps: 10 },
  target: { weightKg: 60, reps: 11 },
  reason: "drop",
};

const EXAMPLE_NOTE = [
  "Warm-up: 40 x 5 | 🎯 42.5 x 5",
  "Set 1: 86 x 6 | 🎯 86 x 7",
  "Set 2: 86 x 6 | 🎯 86 x 7",
  "Failure: 80 x 8 | 🎯 80 x 9",
  "Drop: 60 x 10 | 🎯 60 x 11",
].join("\n");

describe("buildTargetNote", () => {
  it("produces exactly the example note", () => {
    expect(buildTargetNote([warmup, set1, set2, failure, drop], "kg")).toBe(EXAMPLE_NOTE);
  });

  it("returns null when there are no lines", () => {
    expect(buildTargetNote([], "kg")).toBeNull();
    expect(buildTargetNote([{ ...set1, target: null, reason: "no_history" }], "kg")).toBeNull();
  });
});

describe("formatLine", () => {
  it("returns null when there is no target", () => {
    expect(formatLine({ ...set1, target: null, reason: "no_history" }, "kg")).toBeNull();
  });

  it("formats a reps-only set", () => {
    const t: SetTarget = {
      type: "normal",
      label: "Set 1",
      basis: { weightKg: null, reps: 12 },
      target: { weightKg: null, reps: 13 },
      reason: "plus_one",
    };
    expect(formatLine(t, "kg")).toBe("Set 1: 12 reps | 🎯 13 reps");
  });

  it("uses an en dash when there is no basis", () => {
    expect(formatLine({ ...set1, basis: null, reason: "no_history" }, "kg")).toBe("Set 1: – | 🎯 86 x 7");
  });
});

describe("mergePinnedNotes", () => {
  it("keeps an existing note first and appends the target note last", () => {
    expect(mergePinnedNotes(["seat 4"], EXAMPLE_NOTE)).toEqual(["seat 4", EXAMPLE_NOTE]);
  });

  it("is idempotent: writing twice gives no duplicate lines", () => {
    const once = mergePinnedNotes(["seat 4"], EXAMPLE_NOTE);
    expect(mergePinnedNotes(once, EXAMPLE_NOTE)).toEqual(once);
  });

  it("replaces target lines the user typed into our note and keeps their own text", () => {
    const existing = ["seat 4\nSet 1: 86 x 6 | 🎯 86 x 7"];
    expect(mergePinnedNotes(existing, "Set 1: 86 x 6 | 🎯 86 x 8")).toEqual([
      "seat 4",
      "Set 1: 86 x 6 | 🎯 86 x 8",
    ]);
  });

  it("is idempotent when the user typed into our note", () => {
    const existing = ["seat 4\nSet 1: 86 x 6 | 🎯 86 x 7"];
    const once = mergePinnedNotes(existing, EXAMPLE_NOTE);
    expect(mergePinnedNotes(once, EXAMPLE_NOTE)).toEqual(once);
  });

  it("leaves notes without target lines untouched and in order", () => {
    expect(mergePinnedNotes(["a", "b\nc"], null)).toEqual(["a", "b\nc"]);
  });
});

describe("stripTargets", () => {
  it("removes only our target lines", () => {
    const existing = ["seat 4\nfoo\nSet 1: 86 x 6 | 🎯 86 x 7", "bar"];
    expect(stripTargets(existing)).toEqual(["seat 4\nfoo", "bar"]);
  });

  it("drops a note that only had our lines", () => {
    expect(stripTargets([EXAMPLE_NOTE])).toEqual([]);
  });

  it("keeps the marker constant as the spec defines it", () => {
    expect(TARGET_MARK).toBe("| 🎯");
  });
});

describe("formatWeight", () => {
  it("formats kg without trailing zeros", () => {
    expect(formatWeight(86, "kg")).toBe("86");
    expect(formatWeight(42.5, "kg")).toBe("42.5");
    expect(formatWeight(88.5, "kg")).toBe("88.5");
  });

  it("formats kg to lb with one decimal", () => {
    expect(formatWeight(100, "lb")).toBe("220.5");
  });
});
