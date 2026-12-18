import { describe, expect, it } from "vitest";
import { dayHref, dayLabel, dayOffset, dayWord, earlierSameRoutine, isDateParam, nextDateOfRoutine, workoutsOn } from "@/lib/days";
import type { Override, WeeklySchedule } from "@/lib/schedule";

// 2026-12-18 is a Friday.
const TODAY = "2026-12-18";
const upperLegs: WeeklySchedule = new Map([
  [5, { routineId: "upper", title: "Upper" }],
  [6, { routineId: "legs", title: "Legs" }],
  [1, { routineId: "upper", title: "Upper" }],
]);

describe("day labels", () => {
  it("names the nearby days and dates further out", () => {
    expect(dayLabel(TODAY, TODAY)).toBe("Today");
    expect(dayLabel(TODAY, "2026-12-17")).toBe("Yesterday");
    expect(dayLabel(TODAY, "2026-12-19")).toBe("Tomorrow");
    expect(dayLabel(TODAY, "2026-12-20")).toBe("Sun 20 Dec");
    expect(dayLabel(TODAY, "2026-12-16")).toBe("Wed 16 Dec");
  });

  it("counts days across a month end", () => {
    expect(dayOffset("2026-12-30", "2027-01-02")).toBe(3);
    expect(dayOffset(TODAY, "2026-12-11")).toBe(-7);
  });

  it("links today to /today and other days to their date", () => {
    expect(dayHref(TODAY, TODAY)).toBe("/today");
    expect(dayHref(TODAY, "2026-12-19")).toBe("/today/2026-12-19");
    expect(dayWord(TODAY, "2026-12-19")).toBe("tomorrow");
    expect(dayWord(TODAY, "2026-12-21")).toBe("Monday");
  });

  it("accepts only real dates", () => {
    expect(isDateParam("2026-12-19")).toBe(true);
    expect(isDateParam("2026-02-30")).toBe(false);
    expect(isDateParam("tomorrow")).toBe(false);
  });
});

describe("earlierSameRoutine", () => {
  it("blocks a later day while today's same routine is still to do", () => {
    expect(earlierSameRoutine(TODAY, "2026-12-21", "upper", upperLegs, [], false)).toEqual({ date: TODAY, title: "Upper" });
  });

  it("frees it once today's routine is logged", () => {
    expect(earlierSameRoutine(TODAY, "2026-12-21", "upper", upperLegs, [], true)).toBeNull();
  });

  it("knows the next Legs already, with no Legs in between", () => {
    expect(earlierSameRoutine(TODAY, "2026-12-19", "legs", upperLegs, [], false)).toBeNull();
  });

  it("follows moved days", () => {
    const moved: Override[] = [{ date: "2026-12-20", routineId: "legs", title: "Legs", choiceId: "c" }];
    expect(earlierSameRoutine(TODAY, "2026-12-26", "legs", upperLegs, moved, true)).toEqual({ date: "2026-12-19", title: "Legs" });
  });
});

describe("nextDateOfRoutine", () => {
  it("finds the routine's next day after today", () => {
    expect(nextDateOfRoutine(TODAY, "upper", upperLegs, [])).toBe("2026-12-21");
    expect(nextDateOfRoutine(TODAY, "push", upperLegs, [])).toBeNull();
  });
});

describe("workoutsOn", () => {
  it("picks workouts by local start date", () => {
    const workouts = [
      { title: "Legs", start_time: "2026-12-17T09:43:54+00:00" },
      { title: "Late", start_time: "2026-12-17T23:30:00+00:00" },
    ];
    expect(workoutsOn("2026-12-17", workouts, "Europe/Brussels").map((w) => w.title)).toEqual(["Legs"]);
    expect(workoutsOn("2026-12-18", workouts, "Europe/Brussels").map((w) => w.title)).toEqual(["Late"]);
  });
});
