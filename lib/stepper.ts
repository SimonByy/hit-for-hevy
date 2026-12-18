export type StepperInputOptions = {
  min: number;
  max: number;
  /** Number of decimals to keep. 0 for whole numbers. */
  decimals: number;
};

const NUMBER_PATTERN = /^(\d+\.?\d*|\.\d+)$/;

/**
 * Turns text typed into a stepper into a value. Accepts "2,5" and "2.5".
 * Returns null when the text is empty or not a number. Otherwise clamps to min and max,
 * then rounds to the given number of decimals.
 */
export function parseStepperInput(text: string, { min, max, decimals }: StepperInputOptions): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!NUMBER_PATTERN.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  const clamp = (value: number) => Math.min(max, Math.max(min, value));
  const factor = 10 ** decimals;
  // toPrecision removes binary noise, so 12.345 rounds to 12.35 and not 12.34.
  const rounded = Math.round(Number((clamp(parsed) * factor).toPrecision(15))) / factor;
  return clamp(rounded);
}
