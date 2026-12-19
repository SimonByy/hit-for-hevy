import { describe, expect, it } from "vitest";
import { curve, dayNumber, niceTicks, spread, spreadDates } from "@/lib/chart-scale";

describe("chart scales", () => {
  it("picks round steps around the data", () => {
    expect(niceTicks(71, 96)).toEqual([70, 80, 90, 100]);
    expect(niceTicks(0, 5200)).toEqual([0, 2000, 4000, 6000]);
    expect(niceTicks(-3, 8)).toEqual([-5, 0, 5, 10]);
  });
  it("copes with one value and with zero", () => {
    const one = niceTicks(80, 80);
    expect(one[0]).toBeLessThanOrEqual(80);
    expect(one[one.length - 1]).toBeGreaterThanOrEqual(80);
    expect(one.length).toBeGreaterThan(1);
    expect(niceTicks(0, 0).length).toBeGreaterThan(1);
  });
  it("draws a line through every point", () => {
    expect(curve([[0, 10], [10, 0]])).toBe("M0.0,10.0C5.0,10.0 5.0,0.0 10.0,0.0");
    expect(curve([])).toBe("");
  });
  it("spreads dates by time and drops labels that would crowd", () => {
    expect(spreadDates(["2026-01-01", "2026-01-11", "2026-01-20", "2026-01-31"], 4)).toEqual([0, 1, 2, 3]);
    expect(spreadDates(["2026-01-01", "2026-01-28", "2026-01-30", "2026-01-31"], 4)).toEqual([0, 3]);
    expect(spreadDates(["2026-01-01"], 4)).toEqual([0]);
  });
  it("spreads labels with both ends", () => {
    expect(spread(3, 4)).toEqual([0, 1, 2]);
    expect(spread(100, 4)).toEqual([0, 33, 66, 99]);
    expect(dayNumber("2026-03-01") - dayNumber("2026-02-28")).toBe(1);
  });
});
