import type { LoggedExercise, LoggedSet } from "@/lib/stats";

/** The parts of a Hevy workout (GET /v1/workouts and its events) that Progress keeps. */
export type HevyWorkout = {
  id: string;
  title?: string | null;
  start_time: string;
  updated_at?: string;
  exercises?: {
    title: string;
    exercise_template_id: string;
    sets?: { index?: number; type?: string; weight_kg?: number | null; reps?: number | null }[];
  }[];
};

export type HevyWorkoutEvent = { type: "updated"; workout: HevyWorkout } | { type: "deleted"; id: string };

const KIND: Record<string, LoggedSet[0]> = { warmup: "w", normal: "n", failure: "f", dropset: "d" };

/** Keeps only names, set type, weight and reps. Notes, photos and effort ratings are not stored. */
export function compactExercises(workout: HevyWorkout): LoggedExercise[] {
  return (workout.exercises ?? []).map((exercise) => ({
    id: exercise.exercise_template_id,
    title: exercise.title,
    sets: [...(exercise.sets ?? [])]
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((set) => [KIND[set.type ?? "normal"] ?? "n", set.weight_kg ?? null, set.reps ?? null] as const),
  }));
}

/** What a run of events leaves: the newest version of each changed workout, and the deleted ids. */
export function foldEvents(events: readonly HevyWorkoutEvent[]): { updated: HevyWorkout[]; deleted: string[] } {
  const deleted = new Set(events.flatMap((event) => (event.type === "deleted" ? [event.id] : [])));
  const updated = new Map<string, HevyWorkout>();
  for (const event of events) {
    if (event.type !== "updated" || deleted.has(event.workout.id)) continue;
    const known = updated.get(event.workout.id);
    if (!known || Date.parse(event.workout.updated_at ?? "") > Date.parse(known.updated_at ?? "")) {
      updated.set(event.workout.id, event.workout);
    }
  }
  return { updated: [...updated.values()], deleted: [...deleted] };
}
