import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/schedule";
import { finishedSteps, forecast, forecastWeek, keepRoutines, keepWeek, lastPosition, matchRoutine, moveSlot, parseSlots, renameSlots, shortMarks, weekFrom, workoutsOf, type Done, type Slot } from "@/lib/rotation";

// 2026-12-19 is a Saturday. U = Upper, L = Lower, - = rest.
const TODAY = "2026-12-19";
const NAMES: Record<string, string> = { U: "Upper", L: "Lower", P: "Push", Q: "Pull" };
const rotation = (pattern: string): Slot[] =>
  [...pattern].map((c) => (c === "-" ? { routineId: null, title: "" } : { routineId: c, title: NAMES[c] as string }));
const did = (routineId: string, daysAgo: number, skipped = false): Done => ({
  date: addDays(TODAY, -daysAgo),
  routineId,
  title: NAMES[routineId] as string,
  skipped,
});
const show = (pattern: string, done: Done[], moved = false, days = 7) =>
  [...forecast(rotation(pattern), done, TODAY, moved).values()].slice(0, days).map((day) => day.routineId ?? "-").join("");

describe("forecast", () => {
  it("starts with the first workout when nothing was logged", () => {
    expect(show("UL", [])).toBe("ULULULU");
    expect(show("-UL", [])).toBe("UL-UL-U");
  });
  it("gives Lower after a logged Upper, on any weekday", () => {
    for (let ago = 1; ago <= 7; ago++) expect(show("UL", [did("U", ago)])).toBe("LULULUL");
    for (let ago = 1; ago <= 7; ago++) expect(show("UL", [did("L", ago)])).toBe("ULULULU");
  });
  it("shows what was logged today and goes on tomorrow", () => {
    expect(show("UL", [did("U", 0)])).toBe("ULULULU");
    expect(show("UL", [did("U", 1), did("U", 0)])).toBe("ULULULU");
  });
  it("shifts along with an extra workout on the same day", () => {
    expect(show("UL", [did("U", 0), did("L", 0)])).toBe("LULULUL");
  });
  it("counts rest days only when they are in the rotation", () => {
    expect(show("UL-", [did("L", 1)])).toBe("-UL-UL-");
    expect(show("UL-", [did("L", 2)])).toBe("UL-UL-U");
    expect(show("UL-", [did("L", 5)])).toBe("UL-UL-U");
    expect(show("U-L--", [did("L", 1)])).toBe("--U-L--");
  });
  it("drops the rest day when the user trains on it", () => {
    expect(show("UL-", [did("L", 1), did("U", 0)])).toBe("UL-UL-U");
  });
  it("moves everything a day when today is moved", () => {
    expect(show("UL", [did("U", 1)], true)).toBe("-LULULU");
  });
  it("goes on with the next one after a skip", () => {
    expect(show("UL", [did("U", 1), did("L", 0, true)])).toBe("-ULULUL");
    expect(show("UL", [did("U", 2), did("L", 1, true)])).toBe("ULULULU");
  });
  it("has no training without workouts in the rotation", () => {
    expect(show("", [])).toBe("-------");
    expect(show("--", [did("U", 1)])).toBe("-------");
  });
  it("keeps going when the last workouts are no longer in the rotation", () => {
    expect(show("PQ", [did("U", 1)])).toBe("PQPQPQP");
  });
});

describe("lastPosition", () => {
  it("uses the workouts before it when a workout is there twice", () => {
    // Upper, rest, Lower, Upper, Lower, rest: which Lower was it?
    const slots = rotation("UPLULQ");
    expect(lastPosition(slots, [did("U", 4), did("P", 3), did("L", 2)])).toBe(2);
    expect(lastPosition(slots, [did("L", 4), did("U", 3), did("L", 2)])).toBe(4);
  });
  it("uses the rest days in between when the order alone fits twice", () => {
    // Upper, rest, Lower, Upper, rest, Lower, rest: after the second Lower comes the rest day.
    const slots = rotation("U-LU-L-");
    expect(lastPosition(slots, [did("U", 4), did("L", 2), did("U", 1)])).toBe(3);
    expect(lastPosition(slots, [did("U", 6), did("L", 4), did("U", 3), did("L", 1)])).toBe(5);
    expect(lastPosition(slots, [did("U", 3), did("L", 1)])).toBe(2);
    expect(show("U-LU-L-", [did("U", 6), did("L", 4), did("U", 3), did("L", 1)])).toBe("-U-LU-L");
  });
  it("is null before the first workout", () => {
    expect(lastPosition(rotation("UL"), [])).toBeNull();
  });
});

describe("finishedSteps", () => {
  const slots = rotation("UL");
  const workout = (title: string, start_time: string, routine_id: string | null = null) => ({ title, start_time, routine_id });
  it("matches by routine, or by name, and leaves out other workouts", () => {
    expect(matchRoutine({ title: "Anything", routine_id: "L" }, slots)?.title).toBe("Lower");
    expect(matchRoutine({ title: " upper ", routine_id: null }, slots)?.routineId).toBe("U");
    expect(matchRoutine({ title: "Running", routine_id: "x" }, slots)).toBeNull();
  });
  it("sorts by time and uses the user's own date", () => {
    const steps = finishedSteps(
      [workout("Lower", "2026-12-18T23:30:00Z"), workout("Running", "2026-12-18T12:00:00Z"), workout("Upper", "2026-12-18T10:00:00+00:00")],
      [],
      slots,
      "Europe/Brussels",
      TODAY,
    );
    expect(steps.map((s) => [s.title, s.date])).toEqual([["Upper", "2026-12-18"], ["Lower", "2026-12-19"]]);
  });
  it("forgets a skip when the user trained that day after all", () => {
    const skip = { date: TODAY, routineId: "U", title: "Upper" };
    expect(finishedSteps([], [skip], slots, "UTC", TODAY)).toEqual([{ ...skip, skipped: true }]);
    expect(finishedSteps([workout("Upper", `${TODAY}T10:00:00Z`)], [skip], slots, "UTC", TODAY).map((s) => s.skipped)).toEqual([false]);
  });
});

describe("editing", () => {
  it("moves a slot and stays inside the list", () => {
    expect(moveSlot(rotation("UL-"), 2, -1).map((s) => s.routineId)).toEqual(["U", null, "L"]);
    expect(moveSlot(rotation("UL"), 0, -1)).toEqual(rotation("UL"));
  });
  it("drops workouts of another folder", () => {
    expect(keepRoutines(rotation("UL-"), new Set(["U"]))).toEqual(rotation("U-"));
    expect(keepRoutines(rotation("UL-"), new Set())).toEqual([]);
  });
  it("takes over names that changed in Hevy", () => {
    const routines = [{ id: "U", title: "Push day " }, { id: "L", title: "Lower" }];
    expect(renameSlots(rotation("UL-"), routines)?.map((s) => s.title)).toEqual(["Push day", "Lower", ""]);
    expect(renameSlots(rotation("L-"), routines)).toBeNull();
    expect(renameSlots(rotation("P"), routines)).toBeNull();
  });
  it("reads stored slots", () => {
    expect(parseSlots([{ routineId: "a", title: "A" }, { routineId: null, title: "" }, 3, { routineId: 4 }])).toHaveLength(2);
    expect(parseSlots(null)).toEqual([]);
  });
  it("makes short marks that differ", () => {
    expect([...shortMarks(["Upper", "Legs ", "Upper"]).values()]).toEqual(["U", "L"]);
    expect([...shortMarks(["Upper A", "Upper B"]).values()]).toEqual(["UA", "UB"]);
    expect([...shortMarks(["Push", "Pull", "Legs"]).values()]).toEqual(["Pus", "Pul", "Leg"]);
  });
});

describe("train anyway on a rest day", () => {
  const plan = (pattern: string, done: Done[], own: string) =>
    [...forecast(rotation(pattern), done, TODAY, false, { routineId: own, title: NAMES[own] as string }).values()].slice(0, 7).map((day) => day.routineId ?? "-").join("");
  it("puts it on today and goes on from there", () => {
    expect(show("UL-", [did("L", 1)])).toBe("-UL-UL-");
    expect(plan("UL-", [did("L", 1)], "U")).toBe("UL-UL-U");
    expect(plan("UL-", [did("L", 1)], "L")).toBe("L-UL-UL");
  });
  it("gives way to what was really logged", () => {
    expect(plan("UL-", [did("L", 1), did("U", 0)], "L")).toBe("UL-UL-U");
  });
});

describe("fixed days", () => {
  // Monday first; today is Saturday, so a string starts at the sixth day.
  const week = rotation("U-L-U--");
  const none = { moved: new Set<string>(), own: null };
  const days = (done: Done[] = [], changes: Parameters<typeof forecastWeek>[3] = none, pattern = week) =>
    [...forecastWeek(pattern, done, TODAY, changes).values()].slice(0, 9).map((day) => day.routineId ?? "-").join("");
  const moved = (...ago: number[]) => ({ moved: new Set(ago.map((n) => addDays(TODAY, -n))), own: null });

  it("is the same every week, whatever was missed or done extra", () => {
    expect(days()).toBe("--U-L-U--");
    expect(days([did("U", 5)])).toBe("--U-L-U--");
    expect(days([did("L", 0)])).toBe("L-U-L-U--");
  });
  it("puts an own workout on today only", () => {
    expect(days([], { ...none, own: { routineId: "L", title: "Lower" } })).toBe("L-U-L-U--");
    expect(days([did("U", 0)], { ...none, own: { routineId: "L", title: "Lower" } })).toBe("U-U-L-U--");
  });
  it("moves a workout to the next free day", () => {
    const saturday = rotation("U-L--P-");
    expect(days([], none, saturday)).toBe("P-U-L--P-");
    expect(days([], moved(0), saturday)).toBe("-PU-L--P-");
    // Friday's workout, moved yesterday, is for today.
    expect(days([], moved(1))).toBe("U-U-L-U--");
    expect(days([], moved(1, 0))).toBe("-UU-L-U--");
  });
  it("leaves a skipped workout out", () => {
    expect(days([did("P", 0, true)], none, rotation("U-L--P-"))).toBe("--U-L--P-");
  });
  it("starts from what the rotation has for the coming week", () => {
    const start = weekFrom(forecast(rotation("UL-"), [did("L", 1)], TODAY, false), TODAY);
    expect(start.map((slot) => slot.routineId ?? "-").join("")).toBe("L-UL--U");
  });
  it("makes a rest day of a workout outside the folder", () => {
    expect(keepWeek(week, new Set(["U"])).map((slot) => slot.routineId ?? "-").join("")).toBe("U---U--");
  });
  it("lists each workout once to pick from", () => {
    expect(workoutsOf(week)).toEqual([{ routineId: "U", title: "Upper" }, { routineId: "L", title: "Lower" }]);
  });
});
