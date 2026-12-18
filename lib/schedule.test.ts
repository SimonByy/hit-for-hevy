import { describe, expect, it } from "vitest";
import {
  addDays,
  daysWithoutRoutine,
  effectiveDay,
  isoWeekdayOf,
  joinWeekdayNames,
  planMove,
  planSkip,
  setScheduleDay,
  undoChoice,
  type MovePlan,
  type Override,
  type ScheduleDay,
  type WeeklySchedule,
} from "@/lib/schedule";

const monday: ScheduleDay = { weekday: 1, routine_id: "r-upper", routine_title: "Upper" };
const friday: ScheduleDay = { weekday: 5, routine_id: "r-legs", routine_title: "Legs" };

describe("setScheduleDay", () => {
  it("adds a day and keeps Monday first", () => {
    const next = setScheduleDay([friday], 1, { routine_id: "r-upper", routine_title: "Upper" });
    expect(next.map((day) => day.weekday)).toEqual([1, 5]);
  });

  it("replaces the routine of a day", () => {
    const next = setScheduleDay([monday], 1, { routine_id: "r-legs", routine_title: "Legs" });
    expect(next).toEqual([{ weekday: 1, routine_id: "r-legs", routine_title: "Legs" }]);
  });

  it("clears a day to rest when routine is null", () => {
    expect(setScheduleDay([monday, friday], 5, null)).toEqual([monday]);
  });

  it("does not change the input array", () => {
    const input = [monday];
    setScheduleDay(input, 5, null);
    expect(input).toEqual([monday]);
  });
});

describe("daysWithoutRoutine", () => {
  it("returns the days whose routine is not allowed", () => {
    expect(daysWithoutRoutine([monday, friday], new Set(["r-upper"]))).toEqual([friday]);
  });
});

describe("joinWeekdayNames", () => {
  it("joins names in plain English", () => {
    expect(joinWeekdayNames([])).toBe("");
    expect(joinWeekdayNames(["Monday"])).toBe("Monday");
    expect(joinWeekdayNames(["Monday", "Friday"])).toBe("Monday and Friday");
    expect(joinWeekdayNames(["Monday", "Wednesday", "Friday"])).toBe("Monday, Wednesday and Friday");
  });
});

// ---- Weekly schedule with per-date moves and skips (D14) ----
// Letters: U = Upper, L = Lower, - = rest. Pattern starts on Monday.

const UPPER = { routineId: "r-upper", title: "Upper" };
const LOWER = { routineId: "r-lower", title: "Lower" };
const MON = "2026-12-14";
const TUE = "2026-12-15";
const FRI = "2026-12-18";
const SUN = "2026-12-20";
const NEXT_MON = "2026-12-21";

function weekly(pattern: string): WeeklySchedule {
  const map: WeeklySchedule = new Map();
  [...pattern.replace(/\s/g, "")].forEach((ch, index) => {
    if (ch === "U") map.set(index + 1, UPPER);
    if (ch === "L") map.set(index + 1, LOWER);
  });
  return map;
}

/** Renders `days` days from `start` as "U", "L" or "-" separated by spaces. */
function render(start: string, schedule: WeeklySchedule, overrides: Override[], days = 7): string {
  return Array.from({ length: days }, (_, i) => {
    const plan = effectiveDay(addDays(start, i), schedule, overrides);
    if (plan.routineId === null) return "-";
    return plan.routineId === UPPER.routineId ? "U" : "L";
  }).join(" ");
}

function withChoice(overrides: Omit<Override, "choiceId">[], choiceId: string): Override[] {
  return overrides.map((override) => ({ ...override, choiceId }));
}

function okMove(plan: MovePlan): Extract<MovePlan, { ok: true }> {
  if (!plan.ok) throw new Error(`expected a move, got ${plan.reason}`);
  return plan;
}

describe("isoWeekdayOf and addDays", () => {
  it("returns the ISO weekday of a date", () => {
    expect(isoWeekdayOf(MON)).toBe(1);
    expect(isoWeekdayOf(SUN)).toBe(7);
  });

  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays(MON, -1)).toBe("2026-12-13");
  });
});

describe("effectiveDay", () => {
  it("uses the weekly schedule when there is no override", () => {
    expect(effectiveDay(MON, weekly("U-L-UL-"), [])).toEqual({ date: MON, routineId: "r-upper", title: "Upper" });
    expect(effectiveDay(TUE, weekly("U-L-UL-"), [])).toEqual({ date: TUE, routineId: null, title: null });
  });

  it("uses the latest override for a date", () => {
    const overrides: Override[] = [
      { date: MON, routineId: null, title: null, choiceId: "a" },
      { date: MON, routineId: "r-lower", title: "Lower", choiceId: "b" },
    ];
    expect(effectiveDay(MON, weekly("U-L-UL-"), overrides)).toEqual({
      date: MON,
      routineId: "r-lower",
      title: "Lower",
    });
  });
});

describe("planMove", () => {
  it("U - L - U L - → Move → - U L - U L - (move into the next rest day)", () => {
    const plan = okMove(planMove(MON, weekly("U-L-UL-"), []));
    const applied = withChoice(plan.overrides, "c1");
    expect(render(MON, weekly("U-L-UL-"), applied)).toBe("- U L - U L -");
    expect(render(NEXT_MON, weekly("U-L-UL-"), applied)).toBe("U - L - U L -");
    expect(plan.summary).toBe("Upper: Mon to Tue. Your Tue rest day is used.");
  });

  it("U L - U L - - → Move → - U L U L - - (shift up to the first rest day)", () => {
    const schedule = weekly("UL-UL--");
    const plan = okMove(planMove(MON, schedule, []));
    const applied = withChoice(plan.overrides, "c1");
    expect(render(MON, schedule, applied)).toBe("- U L U L - -");
    expect(render(NEXT_MON, schedule, applied)).toBe("U L - U L - -");
    expect(plan.summary).toBe("Upper: Mon to Tue. Lower: Tue to Wed. Your Wed rest day is used.");
  });

  it("U L U L U L U → Move → not offered (no_rest_day) when there is no rest day in the next 7 days", () => {
    const schedule = weekly("ULULULU");
    expect(planMove(MON, schedule, [])).toEqual({ ok: false, reason: "no_rest_day" });
    expect(render(NEXT_MON, schedule, [], 7)).toBe("U L U L U L U");
  });

  it("returns rest_today when today is a rest day", () => {
    expect(planMove(MON, weekly("-UL-UL-"), [])).toEqual({ ok: false, reason: "rest_today" });
  });

  it("moving on Sunday crosses into the next week", () => {
    const schedule = weekly("UL-U-LU");
    const plan = okMove(planMove(SUN, schedule, []));
    const applied = withChoice(plan.overrides, "c1");
    expect(render(SUN, schedule, applied)).toBe("- U U L U - L");
  });

  it("moving twice in a row keeps a consistent schedule with no day holding two workouts", () => {
    const schedule = weekly("U-L-UL-");
    const first = okMove(planMove(MON, schedule, []));
    const afterFirst = withChoice(first.overrides, "c1");
    expect(render(MON, schedule, afterFirst)).toBe("- U L - U L -");

    const second = okMove(planMove(TUE, schedule, afterFirst));
    const afterSecond = [...afterFirst, ...withChoice(second.overrides, "c2")];
    expect(render(MON, schedule, afterSecond)).toBe("- - U L U L -");
    expect(render(MON, schedule, afterSecond, 7).split(" ").filter((d) => d !== "-")).toEqual([
      "U",
      "L",
      "U",
      "L",
    ]);
  });

  it("does not change the following week", () => {
    const schedule = weekly("U-L-UL-");
    const plan = okMove(planMove(MON, schedule, []));
    const applied = withChoice(plan.overrides, "c1");
    expect(render(NEXT_MON, schedule, applied)).toBe(render(NEXT_MON, schedule, []));
    expect(render(NEXT_MON, schedule, applied)).toBe("U - L - U L -");
  });
});

describe("planSkip", () => {
  it("U L - U L - - → Skip → - L - U L - - (today becomes rest, the rest stays)", () => {
    const schedule = weekly("UL-UL--");
    const plan = planSkip(MON, schedule, []);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const applied = withChoice(plan.overrides, "c1");
    expect(render(MON, schedule, applied)).toBe("- L - U L - -");
    expect(render(NEXT_MON, schedule, applied)).toBe("U L - U L - -");
  });

  it("returns rest_today when today is a rest day", () => {
    expect(planSkip(MON, weekly("-UL-UL-"), [])).toEqual({ ok: false, reason: "rest_today" });
  });
});

describe("undoChoice", () => {
  it("removes exactly that choice's overrides and restores the original week", () => {
    const schedule = weekly("U-L-UL-");
    const plan = okMove(planMove(MON, schedule, []));
    const applied = withChoice(plan.overrides, "c1");
    expect(undoChoice(applied, "c1")).toEqual([]);
    expect(render(MON, schedule, undoChoice(applied, "c1"))).toBe("U - L - U L -");
  });

  it("keeps the overrides of other choices", () => {
    const schedule = weekly("UL-UL--");
    const move = okMove(planMove(MON, schedule, []));
    const skip = planSkip(FRI, schedule, []);
    expect(skip.ok).toBe(true);
    if (!skip.ok) return;
    const skipOverride: Override = { ...skip.overrides[0], choiceId: "c2" };
    const all = [...withChoice(move.overrides, "c1"), skipOverride];
    expect(undoChoice(all, "c1")).toEqual([skipOverride]);
  });
});
