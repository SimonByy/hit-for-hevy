import { describe, expect, it } from "vitest";
import {
  LB_IN_KG,
  weightStepBounds,
  weightStepDisplay,
  weightStepKgFromDisplay,
} from "@/lib/units";

describe("weightStepDisplay", () => {
  it("shows kg values as they are", () => {
    expect(weightStepDisplay(2.5, "kg")).toBe(2.5);
  });

  it("converts kg to pounds with one decimal", () => {
    expect(weightStepDisplay(2.5, "lb")).toBe(5.5);
  });
});

describe("weightStepKgFromDisplay", () => {
  it("stores kg values rounded to 3 decimals", () => {
    expect(weightStepKgFromDisplay(2.5, "kg")).toBe(2.5);
  });

  it("converts pounds with the exact pound definition", () => {
    expect(LB_IN_KG).toBe(0.45359237);
    expect(weightStepKgFromDisplay(1, "lb")).toBe(0.454);
    expect(weightStepKgFromDisplay(6.5, "lb")).toBe(2.948);
  });
});

describe("weightStepBounds", () => {
  it("uses 0.5 kg steps with a minimum of 0.5 kg", () => {
    expect(weightStepBounds("kg")).toEqual({ min: 0.5, max: 50, step: 0.5 });
  });

  it("uses 1 lb steps and keeps the stored value within 50 kg", () => {
    const bounds = weightStepBounds("lb");
    expect(bounds.step).toBe(1);
    expect(bounds.min).toBe(1);
    expect(weightStepKgFromDisplay(bounds.max, "lb")).toBeLessThanOrEqual(50);
  });
});
