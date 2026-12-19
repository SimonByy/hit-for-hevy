import { describe, expect, it } from "vitest";
import { addDays, isoWeekdayOf } from "@/lib/schedule";

describe("calendar math", () => {
  it("knows the ISO weekday", () => {
    expect(isoWeekdayOf("2026-12-21")).toBe(1);
    expect(isoWeekdayOf("2026-12-20")).toBe(7);
  });
  it("crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});
