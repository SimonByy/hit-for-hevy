import { describe, expect, it } from "vitest";
import { parseStepperInput } from "@/lib/stepper";

const reps = { min: 1, max: 100, decimals: 0 };
const weight = { min: 0.5, max: 50, decimals: 2 };

describe("parseStepperInput", () => {
  it("accepts a comma as decimal separator", () => {
    expect(parseStepperInput("2,5", weight)).toBe(2.5);
  });

  it("accepts a point as decimal separator", () => {
    expect(parseStepperInput("2.5", weight)).toBe(2.5);
  });

  it("keeps a valid value in range", () => {
    expect(parseStepperInput("100", reps)).toBe(100);
  });

  it("clamps values above max", () => {
    expect(parseStepperInput("150", reps)).toBe(100);
  });

  it("clamps zero to min", () => {
    expect(parseStepperInput("0", reps)).toBe(1);
  });

  it("returns null for empty input", () => {
    expect(parseStepperInput("", reps)).toBeNull();
    expect(parseStepperInput("   ", reps)).toBeNull();
  });

  it("returns null for text that is not a number", () => {
    expect(parseStepperInput("abc", reps)).toBeNull();
  });

  it("rounds to two decimals for weight steps without forcing the grid", () => {
    expect(parseStepperInput("12.345", weight)).toBe(12.35);
  });

  it("rounds to whole numbers for reps", () => {
    expect(parseStepperInput("7.6", reps)).toBe(8);
  });
});
