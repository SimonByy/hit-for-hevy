import { describe, expect, it } from "vitest";
import { isLoggedToday, isRestChoice, nextTrainingDay, resolveChoice, showRoughPanel } from "@/lib/today";
import type { Override, WeeklySchedule } from "@/lib/schedule";

const TODAY = "2026-12-17"; // Thursday

const weekly: WeeklySchedule = new Map([
  [1, { routineId: "r-upper", title: "Upper" }],
  [4, { routineId: "r-legs", title: "Legs" }],
  [6, { routineId: "r-full", title: "Full" }],
]);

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

describe("isLoggedToday", () => {
  it("does not count another routine done today", () => {
    expect(isLoggedToday([{ start_time: "2026-12-17T10:00:00+01:00", routine_id: "LEGS" }], "Europe/Brussels", TODAY, "UPPER")).toBe(false);
  });

  it("is true when a workout started on today's local date", () => {
    expect(isLoggedToday([{ start_time: "2026-12-17T07:10:00+01:00", routine_id: "R" }], "Europe/Brussels", TODAY, "R")).toBe(true);
  });

  it("uses the user's zone for the date", () => {
    // 23:30 UTC on 16 Dec is 17 Dec in Brussels.
    expect(isLoggedToday([{ start_time: "2026-12-16T23:30:00Z", routine_id: "R" }], "Europe/Brussels", TODAY, "R")).toBe(true);
    expect(isLoggedToday([{ start_time: "2026-12-16T23:30:00Z", routine_id: "R" }], "UTC", TODAY, "R")).toBe(false);
  });

  it("is false for older workouts or none at all", () => {
    expect(isLoggedToday([{ start_time: "2026-12-16T18:00:00+01:00", routine_id: "R" }], "Europe/Brussels", TODAY, "R")).toBe(false);
    expect(isLoggedToday([], "Europe/Brussels", TODAY, "R")).toBe(false);
  });

  it("ignores values that are not dates", () => {
    expect(isLoggedToday([{ start_time: "not a date", routine_id: "R" }], "Europe/Brussels", TODAY, "R")).toBe(false);
  });
});

describe("nextTrainingDay", () => {
  it("finds the next scheduled day", () => {
    expect(nextTrainingDay(TODAY, weekly, [])).toEqual({ date: "2026-12-19", title: "Full" });
  });

  it("skips a day that was moved away", () => {
    const overrides: Override[] = [{ date: "2026-12-19", routineId: null, title: null, choiceId: "c1" }];
    expect(nextTrainingDay(TODAY, weekly, overrides)).toEqual({ date: "2026-12-21", title: "Upper" });
  });

  it("uses a moved routine on its new date", () => {
    const overrides: Override[] = [{ date: "2026-12-19", routineId: "r-legs", title: "Legs", choiceId: "c1" }];
    expect(nextTrainingDay(TODAY, weekly, overrides)).toEqual({ date: "2026-12-19", title: "Legs" });
  });

  it("returns null when nothing is scheduled within 7 days", () => {
    expect(nextTrainingDay(TODAY, new Map(), [])).toBeNull();
  });
});
