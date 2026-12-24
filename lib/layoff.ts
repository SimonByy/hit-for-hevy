import { localDateString } from "@/lib/dates";
import { dayOffset } from "@/lib/days";
import { BREAK_DAYS } from "@/lib/progression";
import { matchRoutine, type Slot } from "@/lib/rotation";
import type { HevyWorkout } from "@/lib/workout-data";

/**
 * Back after a break: how long ago this routine was, and the last workout before the break (ISO). known false = this
 * routine was not done lately, so the days count from the last workout of any kind.
 */
export type Layoff = { days: number; since: string; known: boolean };

type Logged = HevyWorkout & { title: string; routine_id?: string | null };

/**
 * Whether `routineId` on `date` is its first time after a break. The break is a gap between any two strength
 * workouts, so a routine that only comes by once in two weeks is no break, and a logged run doesn't end one.
 */
export function layoffOf(routineId: string, date: string, workouts: readonly Logged[], slots: readonly Slot[], timeZone: string): Layoff | null {
  const strength = (workout: Logged) =>
    matchRoutine(workout, slots) !== null || (workout.exercises ?? []).some((exercise) => (exercise.sets ?? []).some((set) => (set.reps ?? 0) > 0));
  const before = workouts
    .filter((workout) => !Number.isNaN(Date.parse(workout.start_time)) && strength(workout))
    .map((workout) => ({ workout, day: localDateString(new Date(workout.start_time), timeZone) }))
    .filter(({ day }) => day < date)
    .sort((a, b) => Date.parse(a.workout.start_time) - Date.parse(b.workout.start_time));
  const last = before.findLastIndex(({ workout }) => (matchRoutine(workout, slots)?.routineId ?? workout.routine_id) === routineId);
  if (before.length === 0) return null;
  const from = last < 0 ? before.length - 1 : last;
  for (let i = before.length - 1; i >= from; i--) {
    if (dayOffset(before[i].day, before[i + 1]?.day ?? date) >= BREAK_DAYS) {
      return { days: dayOffset(before[from].day, date), since: before[i].workout.start_time, known: last >= 0 };
    }
  }
  return null;
}

/** The days on which a workout of the plan was the first after a break, without the days the user trained as planned. */
export function easedDatesOf(workouts: readonly Logged[], slots: readonly Slot[], timeZone: string, plannedDates: ReadonlySet<string>): Set<string> {
  const dates = new Set<string>();
  for (const workout of workouts) {
    const routineId = matchRoutine(workout, slots)?.routineId ?? null;
    if (routineId === null || Number.isNaN(Date.parse(workout.start_time))) continue;
    const date = localDateString(new Date(workout.start_time), timeZone);
    if (!plannedDates.has(date) && layoffOf(routineId, date, workouts, slots, timeZone) !== null) dates.add(date);
  }
  return dates;
}
