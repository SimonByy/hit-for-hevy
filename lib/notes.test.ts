import { describe, expect, it } from "vitest";
import type { SetTarget } from "@/lib/progression";
import {
  buildTargetNote,
  formatLine,
  formatWeight,
  isStyle,
  STYLE_PRESETS,
  isTargetLine,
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
  "Warm-up: 🔥 42.5 x 5",
  "Set 1: 🎯 86 x 7",
  "Set 2: 🎯 86 x 7",
  "Failure: 🎯 80 x 9",
  "Drop: 🎯 60 x 11",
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
    expect(formatLine(t, "kg")).toBe("Set 1: 🎯 13 reps");
  });

  it("shows only the goal, not what was done last time", () => {
    expect(formatLine({ ...set1, basis: null, reason: "no_history" }, "kg")).toBe("Set 1: 🎯 86 x 7");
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

  it("knows its own lines, old and new, and leaves the user's lines alone", () => {
    for (const line of ["Set 1: 86 x 6 | 🎯 86 x 7", "Warm-up: – | 🎯 40 x 5", "Set 12: 🎯 13 reps", "Warm-up 2: 🔥 60 x 3", " Drop: 🎯 60 x 11"]) {
      expect(isTargetLine(line), line).toBe(true);
    }
    for (const line of ["🎯 my own target", "Set 1: slow", "Warm-up: 66 x 3", "Goal 🎯 100", "Set 1: 🎯 pause at the bottom", "Set 1: 🎯 86 x 7 slow", "My Set 1: 🎯 5", "Pause | 🎯 main lift", "Set 1: slow | 🎯 5 x 5", "🔥", ""]) {
      expect(isTargetLine(line), line).toBe(false);
    }
  });

  it("replaces lines in the old style by the new one", () => {
    expect(mergePinnedNotes(["seat 4\nSet 1: 86 x 6 | 🎯 86 x 7"], "Set 1: 🎯 86 x 8")).toEqual(["seat 4", "Set 1: 🎯 86 x 8"]);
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

describe("styles", () => {
  const all = [warmup, set1, failure];
  it("writes the presets", () => {
    expect(STYLE_PRESETS.map((style) => buildTargetNote(all, "kg", style))).toEqual([
      "Warm-up: 🔥 42.5 x 5\nSet 1: 🎯 86 x 7\nFailure: 🎯 80 x 9",
      "🔥 42.5 x 5\n🎯 86 x 7\n🎯 80 x 9",
      "Warm-up: 42.5 x 5\nSet 1: 86 x 7\nFailure: 80 x 9",
      "Warm-up → 42.5 x 5\nSet 1 → 86 x 7\nFailure → 80 x 9",
    ]);
  });
  it("writes own text, also when someone puts the word set in front", () => {
    expect(formatLine(set1, "kg", "Set {set} goal: {goal}")).toBe("Set 1 goal: 86 x 7");
    expect(formatLine(failure, "kg", "Set {set} goal: {goal}")).toBe("Failure goal: 80 x 9");
    expect(formatLine(set1, "kg", "Go get {goal}!")).toBe("Go get 86 x 7!");
    expect(formatLine(set1, "kg", "$& {goal} $1")).toBe("$& 86 x 7 $1");
  });
  it("accepts one line with one goal", () => {
    for (const style of [...STYLE_PRESETS, "> {goal}", "(.*) [{goal}] \\ {set}?"]) expect(isStyle(style), style).toBe(true);
    for (const style of ["", "{goal}", "Set {set}", "{goal} {goal}", "{set} {set} {goal}", "a\n{goal}", " {goal}", `${"x".repeat(60)}{goal}`]) expect(isStyle(style), style).toBe(false);
  });
  it("finds its own lines back in every style it wrote with, and only those", () => {
    const odd = "(.*) [{goal}] \\ {set}? 🎯";
    for (const style of [...STYLE_PRESETS, "Set {set} goal: {goal}", odd]) {
      const note = buildTargetNote(all, "kg", style) as string;
      expect(mergePinnedNotes(["seat 4", note], "new", [style]), style).toEqual(["seat 4", "new"]);
    }
    expect(isTargetLine("anything at all", [odd])).toBe(false);
    expect(isTargetLine("Set 1: 86 x 7 slow", ["{set}: {goal}"])).toBe(false);
  });
  it("leaves someone's own line alone as long as HIT never wrote in that style", () => {
    expect(mergePinnedNotes(["Set 1: 86 x 7"], "Set 1: 86 x 8", [])).toEqual(["Set 1: 86 x 7", "Set 1: 86 x 8"]);
  });
});
