import { describe, expect, it } from "vitest";
import { isValidTimeZone, isoWeekdayInZone, localDateString, nextScheduledDay, weekdayName } from "@/lib/dates";

// 2026-12-20 is a Sunday. 23:30 UTC on that day is already Monday in Brussels and Auckland,
// but still Sunday in New York.
const sundayLateUtc = new Date("2026-12-20T23:30:00Z");

describe("isoWeekdayInZone", () => {
  it("returns Sunday (7) in New York at that instant", () => {
    expect(isoWeekdayInZone(sundayLateUtc, "America/New_York")).toBe(7);
  });

  it("rolls over to Monday (1) in Brussels", () => {
    expect(isoWeekdayInZone(sundayLateUtc, "Europe/Brussels")).toBe(1);
  });

  it("rolls over to Monday (1) in Auckland", () => {
    expect(isoWeekdayInZone(sundayLateUtc, "Pacific/Auckland")).toBe(1);
  });

  it("uses Monday as 1 and Sunday as 7", () => {
    expect(isoWeekdayInZone(new Date("2026-12-21T12:00:00Z"), "UTC")).toBe(1);
    expect(isoWeekdayInZone(new Date("2026-12-20T12:00:00Z"), "UTC")).toBe(7);
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA zones and rejects other strings", () => {
    expect(isValidTimeZone("Europe/Brussels")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});

describe("weekdayName", () => {
  it("maps ISO weekdays to English names", () => {
    expect(weekdayName(1)).toBe("Monday");
    expect(weekdayName(7)).toBe("Sunday");
  });

  it("throws for weekdays outside 1..7", () => {
    expect(() => weekdayName(0)).toThrow(RangeError);
  });
});

describe("nextScheduledDay", () => {
  const days = [
    { weekday: 1, routine_title: "Upper" },
    { weekday: 4, routine_title: "Legs" },
  ];

  it("finds the next day later this week", () => {
    expect(nextScheduledDay(2, days)?.day.routine_title).toBe("Legs");
    expect(nextScheduledDay(2, days)?.daysAhead).toBe(2);
  });

  it("wraps around the end of the week", () => {
    const next = nextScheduledDay(5, days);
    expect(next?.day.routine_title).toBe("Upper");
    expect(next?.daysAhead).toBe(3);
  });

  it("never returns today, even when today is scheduled", () => {
    expect(nextScheduledDay(1, [{ weekday: 1, routine_title: "Upper" }])?.daysAhead).toBe(7);
  });

  it("returns null when nothing is scheduled", () => {
    expect(nextScheduledDay(3, [])).toBeNull();
  });
});

describe("localDateString", () => {
  it("gives the calendar date in the given zone", () => {
    expect(localDateString(sundayLateUtc, "America/New_York")).toBe("2026-12-20");
    expect(localDateString(sundayLateUtc, "Europe/Brussels")).toBe("2026-12-21");
  });
});
