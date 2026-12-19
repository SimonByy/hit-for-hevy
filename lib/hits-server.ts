import "server-only";
import { getDb } from "@/lib/db";
import { workoutsOn } from "@/lib/days";
import { applySetEdits, SetEditError, type SetEdit } from "@/lib/edits";
import { compareWithTargets, type Hits } from "@/lib/hits";
import { badNightsInARow, isRoughNight } from "@/lib/recovery";
import { matchRoutine } from "@/lib/rotation";
import type { RecentWorkout } from "@/lib/rotation-server";
import { loadRoutineTargets, loadTargetSettings, type ExerciseTargets } from "@/lib/targets-server";
import { resolveChoice, type DayChoice } from "@/lib/today";
import type { TodayContext } from "@/lib/today-server";
import { compactExercises, type HevyWorkout } from "@/lib/workout-data";

/** Today's workout of this routine in Hevy, the last one when there are more. */
export function workoutOfToday(ctx: TodayContext, routineId: string, title: string): RecentWorkout | null {
  const same = (name: string) => name.trim().toLowerCase() === title.trim().toLowerCase();
  const today = workoutsOn(ctx.today, ctx.recentWorkouts, ctx.timezone);
  return today.findLast((workout) => workout.routine_id === routineId) ?? today.findLast((workout) => same(workout.title)) ?? null;
}

/** What was done without judging it: for while the targets load, or when Hevy can't give them. */
export const withoutTargets = (workout: HevyWorkout): Hits => compareWithTargets(compactExercises(workout), []);

/**
 * The sets of one day against the targets of that morning. The targets are worked out again from the history
 * before that day's first workout, with the same night and choice, plus the user's own changes when they were
 * added to Hevy.
 */
async function loadHits(userId: string, ctx: TodayContext, date: string, routineId: string, workout: HevyWorkout): Promise<Hits> {
  // Before the first workout of that day, also when the same routine was logged in two parts.
  const starts = workoutsOn(date, ctx.recentWorkouts, ctx.timezone).map((other) => Date.parse(other.start_time));
  const { exercises } = await loadRoutineTargets(userId, routineId, {
    badNightDates: ctx.badNightDates,
    badNightsInARow: badNightsInARow(date, ctx.samples, ctx.ratings),
    choice: resolveChoice(isRoughNight(date, ctx.samples, ctx.ratings).rough, await choiceOn(userId, ctx, date)),
    before: new Date(Math.min(Date.parse(workout.start_time), ...starts)).toISOString(),
  });
  return compareWithTargets(compactExercises(workout), await withOwnChanges(userId, date, routineId, exercises));
}

/** The hits of a workout, or only its sets when there is nothing to compare with: another kind of workout, or no answer from Hevy. */
export async function loadHitsOrSets(userId: string, ctx: TodayContext, date: string, workout: RecentWorkout): Promise<Hits> {
  const routineId = matchRoutine(workout, ctx.slots)?.routineId ?? workout.routine_id ?? null;
  if (routineId === null) return withoutTargets(workout);
  return loadHits(userId, ctx, date, routineId, workout).catch(() => withoutTargets(workout));
}

async function choiceOn(userId: string, ctx: TodayContext, date: string): Promise<DayChoice | null> {
  if (date === ctx.today) return ctx.stored;
  const { data, error } = await getDb().from("day_choices").select("choice").eq("user_id", userId).eq("date", date).maybeSingle();
  if (error) throw new Error("Could not load the choice");
  return data ? (String(data.choice) as DayChoice) : null;
}

async function withOwnChanges(userId: string, date: string, routineId: string, exercises: ExerciseTargets[]): Promise<ExerciseTargets[]> {
  const { data } = await getDb()
    .from("note_backups")
    .select("edits")
    .eq("user_id", userId)
    .eq("routine_id", routineId)
    .eq("local_date", date)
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
