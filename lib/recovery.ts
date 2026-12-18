/** Manual rating of a night. poor = bad, okay/good = not bad (D14). */
export type Rating = "poor" | "okay" | "good";

/** One source's measurements for one night (date = the day you wake up). */
export type NightSample = {
  date: string;
  source: string;
  sleepMinutes: number | null;
  hrvMs: number | null;
  restingHr: number | null;
};

export type Night = { date: string; samples: NightSample[]; rating: Rating | null };

export type NightVerdict = {
  bad: boolean;
  reasons: ("rated_poor" | "short_sleep" | "low_hrv" | "high_rhr")[];
  sleepMinutes: number | null;
  hrvMs: number | null;
  restingHr: number | null;
  source: string | null;
};

const SHORT_SLEEP_MINUTES = 360;
const ROUGH_SLEEP_MINUTES = 300;
/** Days of history before a night that its baseline uses. */
export const BASELINE_DAYS = 28;
/** Nights are only judged this far back (today included). */
export const JUDGED_NIGHTS = 60;
export const MIN_BASELINE_VALUES = 14;

/** Calendar date n days from an ISO date (YYYY-MM-DD), UTC math. */
function shiftDate(date: string, n: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + n)).toISOString().slice(0, 10);
}

function fieldCount(sample: NightSample): number {
  return [sample.sleepMinutes, sample.hrvMs, sample.restingHr].filter((value) => value !== null).length;
}

/** The one source used for a night: most fields present, ties broken alphabetically. Null when no data. */
export function pickNightSample(date: string, history: NightSample[]): NightSample | null {
  let best: NightSample | null = null;
  let bestCount = 0;
  for (const sample of history) {
    if (sample.date !== date) continue;
    const count = fieldCount(sample);
    if (count === 0) continue;
    if (best === null || count > bestCount || (count === bestCount && sample.source < best.source)) {
      best = sample;
      bestCount = count;
    }
  }
  return best;
}

/** Values of one metric for one source over the 28 days before `date` (date itself excluded). */
export function baselineValues(
  history: NightSample[],
  source: string,
  date: string,
  metric: "hrvMs" | "restingHr",
): number[] {
  const from = shiftDate(date, -BASELINE_DAYS);
  const to = shiftDate(date, -1);
  const values: number[] = [];
  for (const sample of history) {
    if (sample.source !== source || sample.date < from || sample.date > to) continue;
    const value = sample[metric];
    if (value !== null) values.push(value);
  }
  return values;
}

type MetricCheck = { evaluable: boolean; flagged: boolean };

/** A metric counts only with tonight's value and at least 14 baseline values. */
function checkMetric(value: number | null, baseline: number[], direction: "low" | "high"): MetricCheck {
  if (value === null || baseline.length < MIN_BASELINE_VALUES) {
    return { evaluable: false, flagged: false };
  }
  const center = mean(baseline);
  const spread = popStdDev(baseline);
  const flagged = direction === "low" ? value < center - spread : value > center + spread;
  return { evaluable: true, flagged };
}

/** Decides whether one date is a bad night, using manual rating first, then the data (D14). */
export function judgeNight(date: string, history: NightSample[], rating: Rating | null): NightVerdict {
  const sample = pickNightSample(date, history);
  const values = {
    sleepMinutes: sample?.sleepMinutes ?? null,
    hrvMs: sample?.hrvMs ?? null,
    restingHr: sample?.restingHr ?? null,
    source: sample?.source ?? null,
  };

  if (rating === "poor") return { bad: true, reasons: ["rated_poor"], ...values };
  if (rating === "okay" || rating === "good") return { bad: false, reasons: [], ...values };
  if (sample === null) return { bad: false, reasons: [], ...values };

  const reasons: NightVerdict["reasons"] = [];
  if (sample.sleepMinutes !== null && sample.sleepMinutes < SHORT_SLEEP_MINUTES) {
    reasons.push("short_sleep");
  }

  const hrv = checkMetric(
    sample.hrvMs,
    baselineValues(history, sample.source, date, "hrvMs"),
    "low",
  );
  const rhr = checkMetric(
    sample.restingHr,
    baselineValues(history, sample.source, date, "restingHr"),
    "high",
  );

  if (hrv.evaluable && rhr.evaluable) {
    if (hrv.flagged && rhr.flagged) reasons.push("low_hrv", "high_rhr");
  } else if (hrv.evaluable && hrv.flagged) {
    reasons.push("low_hrv");
  } else if (rhr.evaluable && rhr.flagged) {
    reasons.push("high_rhr");
  }

  return { bad: reasons.length > 0, reasons, ...values };
}

/** Number of consecutive bad nights ending at `today` (today included), counting at most JUDGED_NIGHTS. */
export function badNightsInARow(today: string, history: NightSample[], ratings: Map<string, Rating>): number {
  let count = 0;
  let date = today;
  while (count < JUDGED_NIGHTS && judgeNight(date, history, ratings.get(date) ?? null).bad) {
    count++;
    date = shiftDate(date, -1);
  }
  return count;
}

/**
 * Whether today shows a "Rough night". A manual Okay/Good rating means today is not rough.
 * Otherwise: rated Poor, under 5 h of sleep, or two or more bad nights in a row.
 */
export function isRoughNight(
  today: string,
  history: NightSample[],
  ratings: Map<string, Rating>,
): { rough: boolean; trigger: "rated_poor" | "under_5h" | "two_bad_nights" | null } {
  const rating = ratings.get(today) ?? null;
  if (rating === "poor") return { rough: true, trigger: "rated_poor" };
  if (rating === "okay" || rating === "good") return { rough: false, trigger: null };

  const sleep = pickNightSample(today, history)?.sleepMinutes ?? null;
  if (sleep !== null && sleep < ROUGH_SLEEP_MINUTES) {
    return { rough: true, trigger: "under_5h" };
  }
  if (badNightsInARow(today, history, ratings) >= 2) {
    return { rough: true, trigger: "two_bad_nights" };
  }
  return { rough: false, trigger: null };
}

/** Minutes covered by the union of sleep intervals (ISO 8601). Overlaps count once; gaps do not count. */
export function mergeSleepSegments(segments: { start: string; end: string }[]): number {
  const intervals = segments
    .map((segment): [number, number] => [Date.parse(segment.start), Date.parse(segment.end)])
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .sort((a, b) => a[0] - b[0]);

  let totalMs = 0;
  let current: [number, number] | null = null;
  for (const [start, end] of intervals) {
    if (current === null) {
      current = [start, end];
    } else if (start > current[1]) {
      totalMs += current[1] - current[0];
      current = [start, end];
    } else if (end > current[1]) {
      current[1] = end;
    }
  }
  if (current !== null) totalMs += current[1] - current[0];

  return Math.round(totalMs / 60_000);
}

/** 432 → "7 h 12 min", 60 → "1 h 0 min", 45 → "45 min". */
export function formatSleep(minutes: number): string {
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return hours === 0 ? `${rest} min` : `${hours} h ${rest} min`;
}

/** Arithmetic mean. Returns 0 for an empty list. */
export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((sum, x) => sum + x, 0) / xs.length;
}

/** Population standard deviation. Returns 0 for an empty list. */
export function popStdDev(xs: number[]): number {
  if (xs.length === 0) return 0;
  const center = mean(xs);
  return Math.sqrt(xs.reduce((sum, x) => sum + (x - center) ** 2, 0) / xs.length);
}
