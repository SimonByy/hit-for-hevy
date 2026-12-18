/** Weekday names, Monday first. Index 0 is ISO weekday 1. */
export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const SHORT_WEEKDAY_TO_ISO: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

/** True when the runtime knows the IANA time zone name. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** ISO weekday (1 = Monday ... 7 = Sunday) of an instant, as seen in the given time zone. */
export function isoWeekdayInZone(date: Date, timeZone: string): number {
  const short = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(date);
  const value = SHORT_WEEKDAY_TO_ISO[short];
  if (value === undefined) {
    throw new RangeError(`Unexpected weekday "${short}" for time zone ${timeZone}`);
  }
  return value;
}

/** English name for an ISO weekday (1..7). */
export function weekdayName(isoWeekday: number): string {
  const name = WEEKDAY_NAMES[isoWeekday - 1];
  if (name === undefined) {
    throw new RangeError(`Invalid ISO weekday ${isoWeekday}`);
  }
  return name;
}

/**
 * The next scheduled day after today, wrapping around the week. Today itself is never returned.
 * Returns null when nothing is scheduled.
 */
export function nextScheduledDay<T extends { weekday: number }>(
  todayWeekday: number,
  days: readonly T[],
): { day: T; daysAhead: number } | null {
  for (let ahead = 1; ahead <= 7; ahead++) {
    const weekday = ((todayWeekday - 1 + ahead) % 7) + 1;
    const day = days.find((candidate) => candidate.weekday === weekday);
    if (day) {
      return { day, daysAhead: ahead };
    }
  }
  return null;
}

/** The calendar date (YYYY-MM-DD) of an instant as seen in the given time zone. */
export function localDateString(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
