import "server-only";
import { getDb } from "@/lib/db";
import { workoutsOn } from "@/lib/days";
import { applySetEdits, SetEditError, type SetEdit } from "@/lib/edits";
import { compareWithTargets, type Hits } from "@/lib/hits";
import { loadRoutineTargets, loadTargetSettings, type ExerciseTargets } from "@/lib/targets-server";
import { resolveChoice } from "@/lib/today";
import type { TodayContext } from "@/lib/today-server";
import { compactExercises, type HevyWorkout } from "@/lib/workout-data";

/** Today's workout of this routine in Hevy, the last one when there are more. */
export function workoutOfToday(ctx: TodayContext, routineId: string, title: string): HevyWorkout | null {
  const same = (name: string) => name.trim().toLowerCase() === title.trim().toLowerCase();
  const today = workoutsOn(ctx.today, ctx.recentWorkouts, ctx.timezone);
  return today.findLast((workout) => workout.routine_id === routineId) ?? today.findLast((workout) => same(workout.title)) ?? null;
}

/** What was done today without judging it: for while the targets load, or when Hevy can't give them. */
export const withoutTargets = (workout: HevyWorkout): Hits => compareWithTargets(compactExercises(workout), []);

/**
 * Today's sets against the targets of this morning. The targets are worked out again from the history before this
 * workout, with the same choices, plus the user's own changes when they were added to Hevy.
 */
export async function loadHits(userId: string, ctx: TodayContext, routineId: string, workout: HevyWorkout): Promise<Hits> {
  // This morning is before the first workout of today, also when the same routine was logged in two parts.
  const starts = workoutsOn(ctx.today, ctx.recentWorkouts, ctx.timezone).map((other) => Date.parse(other.start_time));
  const { exercises } = await loadRoutineTargets(userId, routineId, {
    badNightDates: ctx.badNightDates,
    badNightsInARow: ctx.badNightsInARow,
    choice: resolveChoice(ctx.rough.rough, ctx.stored),
    before: new Date(Math.min(Date.parse(workout.start_time), ...starts)).toISOString(),
  });
  return compareWithTargets(compactExercises(workout), await withOwnChanges(userId, ctx.today, routineId, exercises));
}

async function withOwnChanges(userId: string, today: string, routineId: string, exercises: ExerciseTargets[]): Promise<ExerciseTargets[]> {
  const { data } = await getDb()
    .from("note_backups")
    .select("edits")
    .eq("user_id", userId)
    .eq("routine_id", routineId)
    .eq("local_date", today)
    .eq("status", "written")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const edits = (data?.edits ?? []) as SetEdit[];
  if (edits.length === 0) return exercises;
  try {
    return applySetEdits(exercises, edits, (await loadTargetSettings(userId)).unit);
  } catch (error) {
    // The routine changed in Hevy since: the changes no longer fit, the targets still do.
    if (error instanceof SetEditError) return exercises;
    throw error;
  }
}
