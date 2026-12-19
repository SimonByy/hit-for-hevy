import {
  baselineValues,
  mean,
  MIN_BASELINE_VALUES,
  pickNightSample,
  popStdDev,
  type NightSample,
} from "@/lib/recovery";

/** Sleep that fills the sleep ring. */
export const FULL_SLEEP_MINUTES = 480;

export type RingMetric = "sleep" | "hrv" | "rhr";

/** "8h55", short enough to sit under a ring. */
function shortSleep(minutes: number): string {
  const whole = Math.round(minutes);
  return `${Math.floor(whole / 60)}h${String(whole % 60).padStart(2, "0")}`;
}

/**
 * One ring of the "Last night" group. fill is 0..1, or null when there is nothing to show yet
 * (no value, or not enough nights to know the user's own normal).
 */
/** label goes inside the ring; name is the full name, for screen readers. */
export type Ring = { metric: RingMetric; label: string; fill: number | null; value: string; note: string | null; name: string };

const LEARNING = "Learning";

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/**
 * HRV and resting heart rate are only ever compared with the user's own 28-day normal from the same
 * source (never with other people or brands). Full ring = at or better than that normal; it empties
 * over two standard deviations the wrong way. Notes use the same 1-SD line as the bad-night rule.
 */
function baselineRing(
  metric: "hrv" | "rhr",
  value: number | null,
  baseline: number[],
): Pick<Ring, "fill" | "note"> {
  if (value === null) return { fill: null, note: null };
  if (baseline.length < MIN_BASELINE_VALUES) return { fill: null, note: LEARNING };
  const spread = popStdDev(baseline);
  const z = spread === 0 ? 0 : (value - mean(baseline)) / spread;
  // For HRV higher is better; for resting heart rate lower is better.
  const better = metric === "hrv" ? z : -z;
  const fill = better >= 0 ? 1 : clamp01(1 + better / 2);
  const note = z >= 1 ? "Above normal" : z <= -1 ? "Below normal" : "Normal";
  return { fill, note };
}

/** The three rings for the night that ends on `date` (the day you wake up). */
export function nightRings(date: string, history: NightSample[]): Ring[] {
  const sample = pickNightSample(date, history);
  const sleep = sample?.sleepMinutes ?? null;
  const hrv = sample?.hrvMs ?? null;
  const rhr = sample?.restingHr ?? null;
  const source = sample?.source ?? "";

  const hrvRing = baselineRing("hrv", hrv, sample ? baselineValues(history, source, date, "hrvMs") : []);
  const rhrRing = baselineRing("rhr", rhr, sample ? baselineValues(history, source, date, "restingHr") : []);

  return [
    {
      metric: "sleep",
      label: "Sleep",
      name: "Sleep",
      fill: sleep === null ? null : clamp01(sleep / FULL_SLEEP_MINUTES),
      value: sleep === null ? "–" : shortSleep(sleep),
      note: null,
    },
    { metric: "hrv", label: "HRV", name: "Heart rate variability", ...hrvRing, value: hrv === null ? "–" : `${Math.round(hrv)} ms` },
    { metric: "rhr", label: "RHR", name: "Resting heart rate", ...rhrRing, value: rhr === null ? "–" : `${Math.round(rhr)} bpm` },
  ];
}
