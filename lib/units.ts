export type WeightUnit = "kg" | "lb";

/** Exact definition of the pound in kilograms. */
export const LB_IN_KG = 0.45359237;

/** Upper limit for the stored weight step, in kg (matches the API). */
export const WEIGHT_STEP_MAX_KG = 50;

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

function roundForDisplay(value: number, unit: WeightUnit): number {
  return unit === "kg" ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;
}

/** The weight step converted to the chosen unit, rounded for display. */
export function weightStepDisplay(stepKg: number, unit: WeightUnit): number {
  const value = unit === "kg" ? stepKg : stepKg / LB_IN_KG;
  return roundForDisplay(value, unit);
}

/** Stepper limits in the chosen unit. The step is 0.5 kg or 1 lb. */
export function weightStepBounds(unit: WeightUnit): { min: number; max: number; step: number } {
  const maxKg = WEIGHT_STEP_MAX_KG;
  return unit === "kg"
    ? { min: 0.5, max: maxKg, step: 0.5 }
    : { min: 1, max: Math.floor((maxKg / LB_IN_KG) * 10) / 10, step: 1 };
}

/** Converts a value entered in the chosen unit to kg, rounded to 3 decimals for storage. */
export function weightStepKgFromDisplay(value: number, unit: WeightUnit): number {
  return round3(unit === "kg" ? value : value * LB_IN_KG);
}
