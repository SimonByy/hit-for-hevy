import "server-only";
import { getDb } from "@/lib/db";
import { listAllRoutines } from "@/lib/hevy/client";
import type { RepRange } from "@/lib/progression";
import { rangeOfSets, takesRepRange } from "@/lib/routine";
import { muscleOf, type Muscle } from "@/lib/stats";
import { saveInfoOf } from "@/lib/workouts-server";

/** The user's own rep ranges, keyed by exercise template id. */
export async function loadRepRanges(userId: string): Promise<Map<string, RepRange>> {
  const { data, error } = await getDb().from("exercise_rep_ranges").select("exercise_template_id, rep_min, rep_max").eq("user_id", userId);
  if (error) throw new Error("Could not load rep ranges");
  return new Map((data ?? []).map((row) => [String(row.exercise_template_id), { min: Number(row.rep_min), max: Number(row.rep_max) }]));
}

export type RepRangeExercise = {
  templateId: string;
  title: string;
  muscle: Muscle;
  custom: RepRange | null;
  /** What applies without a custom range: the one of the routine in Hevy, or the default of Settings. */
  fallback: RepRange;
};

/** The exercises of the user's routines that a rep range matters for, by name. */
export async function loadRepRangeExercises(userId: string, folderId: number | null, defaults: RepRange): Promise<RepRangeExercise[]> {
  const [all, own] = await Promise.all([listAllRoutines(userId), loadRepRanges(userId)]);
  const routines = all.filter((routine) => folderId === null || routine.folder_id === folderId);
  const ids = [...new Set(routines.flatMap((routine) => (routine.exercises ?? []).map((e) => e.exercise_template_id)))];
  // An exercise that was never logged is looked up once. Without an answer it is still in the list, under Other.
  await saveInfoOf(userId, ids).catch(() => console.error("Could not look up exercises"));
  const { data } = await getDb().from("exercise_info").select("template_id, type, muscle").eq("user_id", userId).in("template_id", ids);
  const infos = new Map((data ?? []).map((row) => [String(row.template_id), { type: String(row.type), muscle: String(row.muscle) }]));
  const found = new Map<string, RepRangeExercise>();
  for (const routine of routines) {
    for (const { exercise_template_id: templateId, title, sets = [] } of routine.exercises ?? []) {
      const info = infos.get(templateId);
      if (found.has(templateId) || !takesRepRange(info?.type, sets)) continue;
      found.set(templateId, { templateId, title, muscle: muscleOf(info?.muscle ?? "other"), custom: own.get(templateId) ?? null, fallback: rangeOfSets(sets) ?? defaults });
    }
  }
  return [...found.values()].sort((a, b) => a.title.localeCompare(b.title, "en"));
}
