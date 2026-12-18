import { localDateString } from "@/lib/dates";
import { addDays, effectiveDay, type DayPlan, type Override, type WeeklySchedule } from "@/lib/schedule";
import type { RoughChoice } from "@/lib/progression";

/** A choice stored per day in day_choices. */
export type DayChoice = "match" | "move" | "skip" | "train";

/** The rough-night panel: only on a training day that is not logged in Hevy yet, on a rough night. */
export function showRoughPanel(input: { training: boolean; logged: boolean; rough: boolean }): boolean {
  return input.training && !input.logged && input.rough;
}

/**
 * The rule-1 choice used for targets. Without a panel there is no choice ("none").
 * With a panel: the stored Train choice, otherwise Match last time (the preselected row).
 */
export function resolveChoice(panel: boolean, stored: DayChoice | null): RoughChoice {
  if (!panel) return "none";
  return stored === "train" ? "train" : "match";
}

/** True when the stored choice moves or skips the day (the day then shows as a rest day). */
export function isRestChoice(stored: DayChoice | null): boolean {
  return stored === "move" || stored === "skip";
}

/** True when any workout in the list started on today's local date. */
/** Whether today's planned routine was already logged in Hevy today (another workout doesn't count). */
export function isLoggedToday(
  workouts: readonly { start_time: string; routine_id?: string | null }[],
  timeZone: string,
  today: string,
  routineId: string,
): boolean {
  return workouts.some((workout) => {
    const started = new Date(workout.start_time);
    return (
      !Number.isNaN(started.getTime()) &&
      localDateString(started, timeZone) === today &&
      workout.routine_id === routineId
    );
  });
}

/** The next day with a routine after today (effective, so moves and skips count). Null within 7 days. */
export function nextTrainingDay(
  today: string,
  weekly: WeeklySchedule,
  overrides: Override[],
): { date: string; title: string } | null {
  for (let ahead = 1; ahead <= 7; ahead++) {
    const day: DayPlan = effectiveDay(addDays(today, ahead), weekly, overrides);
    if (day.routineId !== null && day.title !== null) {
      return { date: day.date, title: day.title };
    }
  }
  return null;
}
