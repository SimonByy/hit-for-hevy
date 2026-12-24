import type { DayPlan } from "@/lib/rotation";
import type { RoughChoice } from "@/lib/progression";

/** A choice stored per day in day_choices. own = a workout picked for a rest day. */
export type DayChoice = "match" | "move" | "skip" | "train" | "own";

/** The rough-night panel: only on a training day that is not logged in Hevy yet, on a rough night. */
export function showRoughPanel(input: { training: boolean; logged: boolean; rough: boolean }): boolean {
  return input.training && !input.logged && input.rough;
}

/**
 * After a break the same stored choices mean something else: Continue as planned (train), otherwise Ease back in
 * (the preselected row). Without a break it is the rough night that counts.
 */
export function choiceOfDay(input: { layoff: boolean; panel: boolean; stored: DayChoice | null }): RoughChoice {
  if (!input.layoff) return resolveChoice(input.panel, input.stored);
  return input.stored === "train" ? "train" : "ease";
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

/** The next day with a workout after today, or null. */
export function nextTrainingDay(today: string, days: ReadonlyMap<string, DayPlan>): { date: string; title: string } | null {
  for (const day of days.values()) {
    if (day.date > today && day.routineId !== null && day.title !== null) return { date: day.date, title: day.title };
  }
  return null;
}
