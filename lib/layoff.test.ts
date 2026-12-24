import { describe, expect, it } from "vitest";
import { easedDatesOf, layoffOf } from "@/lib/layoff";
import { choiceOfDay } from "@/lib/today";

const slots = [{ routineId: "u", title: "Upper" }, { routineId: "l", title: "Lower" }];
const at = (day: string, routine: string | null, title = "x", reps: number | null = 8) => ({
  id: day,
  title,
  routine_id: routine,
  start_time: `${day}T17:00:00Z`,
  exercises: [{ index: 0, title: "e", exercise_template_id: "e", sets: [{ index: 0, type: "normal" as const, weight_kg: 50, reps }] }],
});
const off = (date: string, ...workouts: ReturnType<typeof at>[]) => layoffOf("u", date, workouts, slots, "Europe/Brussels");

describe("layoffOf", () => {
  it("sees a break of two weeks, not one of 13 days", () => {
    expect(off("2026-12-15", at("2026-12-01", "u"))).toEqual({ days: 14, since: "2026-12-01T17:00:00Z", known: true });
    expect(off("2026-12-14", at("2026-12-01", "u"))).toBeNull();
  });
  it("also eases the other workout once training has started again", () => {
    const list = [at("2026-12-01", "u"), at("2026-12-02", "l"), at("2026-12-20", "l")];
    expect(off("2026-12-21", ...list)).toEqual({ days: 20, since: "2026-12-02T17:00:00Z", known: true });
    expect(off("2026-12-24", ...list, at("2026-12-21", "u"))).toBeNull();
  });
  it("is no break when other workouts went on", () => {
    expect(off("2026-12-20", at("2026-12-01", "u"), at("2026-12-08", "l"), at("2026-12-15", "l"))).toBeNull();
  });
  it("doesn't let a run end the break", () => {
    expect(off("2026-12-20", at("2026-12-01", "u"), at("2026-12-10", null, "Run", null))?.days).toBe(19);
  });
  it("counts from the last workout when this routine is new", () => {
    expect(off("2026-12-20", at("2026-12-01", "l"))).toEqual({ days: 19, since: "2026-12-01T17:00:00Z", known: false });
    expect(off("2026-12-20", at("2026-12-01", "l"), at("2026-12-18", "l"))).toBeNull();
    expect(off("2026-12-20")).toBeNull();
  });
});

describe("easedDatesOf", () => {
  const list = [at("2026-11-01", "u"), at("2026-11-02", "l"), at("2026-11-30", "u"), at("2026-12-01", "l"), at("2026-12-04", "u")];
  it("has the first Upper and the first Lower after the break", () => {
    expect([...easedDatesOf(list, slots, "Europe/Brussels", new Set())]).toEqual(["2026-11-30", "2026-12-01"]);
  });
  it("leaves out days trained as planned", () => {
    expect([...easedDatesOf(list, slots, "Europe/Brussels", new Set(["2026-11-30"]))]).toEqual(["2026-12-01"]);
  });
});

describe("choiceOfDay", () => {
  it("eases after a break unless the user trains as planned", () => {
    expect(choiceOfDay({ layoff: true, panel: false, stored: null })).toBe("ease");
    expect(choiceOfDay({ layoff: true, panel: true, stored: "match" })).toBe("ease");
    expect(choiceOfDay({ layoff: true, panel: true, stored: "train" })).toBe("train");
    expect(choiceOfDay({ layoff: false, panel: true, stored: null })).toBe("match");
    expect(choiceOfDay({ layoff: false, panel: false, stored: "train" })).toBe("none");
  });
});
