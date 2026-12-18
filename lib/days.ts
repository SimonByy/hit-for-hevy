import { localDateString, weekdayName } from "@/lib/dates";
import { addDays, effectiveDay, isoWeekdayOf, type Override, type WeeklySchedule } from "@/lib/schedule";

/** How far the day switcher on Today goes back and ahead. */
export const DAYS_BACK = 7;
export const DAYS_AHEAD = 7;
/** How far ahead "Next Upper targets" looks for the routine's next day. */
export const PREVIEW_DAYS_AHEAD = 14;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Whole days from `today` to `date` (both YYYY-MM-DD). */
export function dayOffset(today: string, date: string): number {
  const ms = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.round((ms(date) - ms(today)) / 86_400_000);
}

/** A real calendar date in YYYY-MM-DD form. */
export function isDateParam(value: string): boolean {
  return DATE_PATTERN.test(value) && addDays(value, 0) === value;
}

/** "Today", "Yesterday", "Tomorrow", else "Sun 20 Dec". */
export function dayLabel(today: string, date: string): string {
  const offset = dayOffset(today, date);
  if (offset === 0) return "Today";
  if (offset === -1) return "Yesterday";
  if (offset === 1) return "Tomorrow";
  const weekday = weekdayName(isoWeekdayOf(date)).slice(0, 3);
  return `${weekday} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}

/** The page of a day: Today itself lives at /today. */
export function dayHref(today: string, date: string): string {
  return date === today ? "/today" : `/today/${date}`;
}

/** The weekday as a word for texts: "today", "tomorrow" or "Thursday". */
export function dayWord(today: string, date: string): string {
  const offset = dayOffset(today, date);
  if (offset === 0) return "today";
  if (offset === 1) return "tomorrow";
  return weekdayName(isoWeekdayOf(date));
}

/**
 * The targets of a later day are not known yet while the same routine still comes on an earlier day
 * (today, if not logged yet, up to the day before). Returns that earlier day, or null when the
 * targets can be shown now.
 */
export function earlierSameRoutine(
  today: string,
  date: string,
  routineId: string,
  weekly: WeeklySchedule,
  overrides: Override[],
  loggedToday: boolean,
): { date: string; title: string } | null {
  for (let d = today; d < date; d = addDays(d, 1)) {
    if (d === today && loggedToday) continue;
    const plan = effectiveDay(d, weekly, overrides);
    if (plan.routineId === routineId) return { date: d, title: plan.title ?? "" };
  }
  return null;
}

/** The next day after today with this routine, within PREVIEW_DAYS_AHEAD. */
export function nextDateOfRoutine(
  today: string,
  routineId: string,
  weekly: WeeklySchedule,
  overrides: Override[],
): string | null {
  for (let ahead = 1; ahead <= PREVIEW_DAYS_AHEAD; ahead++) {
    const date = addDays(today, ahead);
    if (effectiveDay(date, weekly, overrides).routineId === routineId) return date;
  }
  return null;
}

/** Workouts that started on `date` in the user's time zone, oldest first. */
export function workoutsOn<T extends { start_time: string }>(date: string, workouts: readonly T[], timeZone: string): T[] {
  return workouts
    .filter((w) => {
      const started = new Date(w.start_time);
      return !Number.isNaN(started.getTime()) && localDateString(started, timeZone) === date;
    })
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
}
