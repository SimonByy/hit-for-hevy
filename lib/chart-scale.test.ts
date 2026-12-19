import { describe, expect, it } from "vitest";
import { dayNumber, niceTicks, spread } from "@/lib/chart-scale";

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
  it("spreads labels with both ends", () => {
    expect(spread(3, 4)).toEqual([0, 1, 2]);
    expect(spread(100, 4)).toEqual([0, 33, 66, 99]);
    expect(dayNumber("2026-03-01") - dayNumber("2026-02-28")).toBe(1);
  });
});
