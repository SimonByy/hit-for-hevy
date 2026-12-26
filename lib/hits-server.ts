import "server-only";
import { getDb } from "@/lib/db";
import { workoutsOn } from "@/lib/days";
import { applySetEdits, SetEditError, type SetEdit } from "@/lib/edits";
import { compareWithTargets, type Hits } from "@/lib/hits";
import { layoffOf } from "@/lib/layoff";
import { badNightsInARow, isRoughNight } from "@/lib/recovery";
import { matchRoutine } from "@/lib/rotation";
import type { RecentWorkout } from "@/lib/rotation-server";
import { isRecord, type LoggedSet } from "@/lib/stats";
import {
  exerciseInputs,
  loadRoutineTargets,
  loadTargetSettings,
  LOOKUP_CONCURRENCY,
  mapWithLimit,
  type ExerciseTargets,
  type InputsMemo,
} from "@/lib/targets-server";
import { choiceOfDay, type DayChoice } from "@/lib/today";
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
async function loadTargetsOf(
  userId: string,
  ctx: TodayContext,
  date: string,
  routineId: string,
  before: string,
  inputs: InputsMemo,
): Promise<ExerciseTargets[]> {
  const layoff = layoffOf(routineId, date, ctx.recentWorkouts, ctx.slots, ctx.timezone);
  const stored = await choiceOn(userId, ctx, date);
  const { exercises } = await loadRoutineTargets(userId, routineId, {
    badNightDates: ctx.badNightDates,
    badNightsInARow: badNightsInARow(date, ctx.samples, ctx.ratings),
    choice: choiceOfDay({ layoff: layoff !== null, panel: isRoughNight(date, ctx.samples, ctx.ratings).rough, stored }),
    layoff,
    easedDates: ctx.easedDates,
    workouts: ctx.recentWorkouts,
    before,
    inputs,
  });
  return withOwnChanges(userId, date, routineId, exercises);
}

const KIND = { warmup: "w", normal: "n", failure: "f", dropset: "d" } as const;

/** The exercises of this workout with a new best, against everything Hevy has from before that day. */
async function loadRecords(userId: string, workout: HevyWorkout, before: string, inputs: InputsMemo): Promise<Set<string>> {
  const sets = new Map<string, LoggedSet[]>();
  for (const exercise of compactExercises(workout)) sets.set(exercise.id, [...(sets.get(exercise.id) ?? []), ...exercise.sets]);
  const found = await mapWithLimit([...sets], LOOKUP_CONCURRENCY, async ([id, now]) => {
    const { type, entries } = await exerciseInputs(userId, id, inputs);
    const earlier = entries
      .filter((entry) => Date.parse(entry.workout_start_time) < Date.parse(before))
      .map((entry): LoggedSet => [KIND[entry.set_type] ?? "n", entry.weight_kg, entry.reps]);
    return isRecord(type, now, earlier) ? id : null;
  });
  return new Set(found.filter((id) => id !== null));
}

/** The hits and PRs of a workout. Without targets (another kind of workout) or without Hevy's answer only what is known. */
export async function loadHitsOrSets(userId: string, ctx: TodayContext, date: string, workout: RecentWorkout): Promise<Hits> {
  const routineId = matchRoutine(workout, ctx.slots)?.routineId ?? workout.routine_id ?? null;
  // Before the first workout of that day, also when the same routine was logged in two parts.
  const starts = workoutsOn(date, ctx.recentWorkouts, ctx.timezone).map((other) => Date.parse(other.start_time));
  const before = new Date(Math.min(Date.parse(workout.start_time), ...starts)).toISOString();
  const inputs: InputsMemo = new Map();
  const [targets, records] = await Promise.all([
    routineId === null ? [] : loadTargetsOf(userId, ctx, date, routineId, before, inputs).catch(() => []),
    loadRecords(userId, workout, before, inputs).catch(() => new Set<string>()),
  ]);
  return compareWithTargets(compactExercises(workout), targets, records);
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
