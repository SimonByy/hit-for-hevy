import { describe, expect, it } from "vitest";
import { isRestChoice, nextTrainingDay, resolveChoice, showRoughPanel } from "@/lib/today";

const TODAY = "2026-12-17"; // Thursday

describe("showRoughPanel", () => {
  it("shows only on a training day, not logged yet, on a rough night", () => {
    expect(showRoughPanel({ training: true, logged: false, rough: true })).toBe(true);
    expect(showRoughPanel({ training: false, logged: false, rough: true })).toBe(false);
    expect(showRoughPanel({ training: true, logged: true, rough: true })).toBe(false);
    expect(showRoughPanel({ training: true, logged: false, rough: false })).toBe(false);
  });
});

describe("resolveChoice", () => {
  it("is none without a panel, whatever was stored", () => {
    expect(resolveChoice(false, null)).toBe("none");
    expect(resolveChoice(false, "train")).toBe("none");
  });

  it("preselects match last time when nothing is stored", () => {
    expect(resolveChoice(true, null)).toBe("match");
  });

  it("uses train when chosen, and match for match", () => {
    expect(resolveChoice(true, "train")).toBe("train");
    expect(resolveChoice(true, "match")).toBe("match");
  });

  it("falls back to match for move or skip (those days are rest days anyway)", () => {
    expect(resolveChoice(true, "move")).toBe("match");
    expect(resolveChoice(true, "skip")).toBe("match");
  });
});

describe("isRestChoice", () => {
  it("is true for move and skip only", () => {
    expect(isRestChoice("move")).toBe(true);
    expect(isRestChoice("skip")).toBe(true);
    expect(isRestChoice("match")).toBe(false);
    expect(isRestChoice("train")).toBe(false);
    expect(isRestChoice(null)).toBe(false);
  });
});

describe("nextTrainingDay", () => {
  it("finds the next day with a workout after today", () => {
    const days = new Map([
      [TODAY, { date: TODAY, routineId: "u", title: "Upper" }],
      ["2026-12-18", { date: "2026-12-18", routineId: null, title: null }],
      ["2026-12-19", { date: "2026-12-19", routineId: "l", title: "Lower" }],
    ]);
    expect(nextTrainingDay(TODAY, days)).toEqual({ date: "2026-12-19", title: "Lower" });
    expect(nextTrainingDay("2026-12-19", days)).toBeNull();
  });
});
