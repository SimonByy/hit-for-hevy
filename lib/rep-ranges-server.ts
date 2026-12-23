import "server-only";
import { getDb } from "@/lib/db";
import { listAllRoutines } from "@/lib/hevy/client";
import type { RepRange } from "@/lib/progression";
import { rangeOfSets, takesRepRange } from "@/lib/routine";

/** The user's own rep ranges, keyed by exercise template id. */
export async function loadRepRanges(userId: string): Promise<Map<string, RepRange>> {
  const { data, error } = await getDb().from("exercise_rep_ranges").select("exercise_template_id, rep_min, rep_max").eq("user_id", userId);
  if (error) throw new Error("Could not load rep ranges");
  return new Map((data ?? []).map((row) => [String(row.exercise_template_id), { min: Number(row.rep_min), max: Number(row.rep_max) }]));
}

export type RepRangeExercise = {
  templateId: string;
  title: string;
  custom: RepRange | null;
  /** What applies without a custom range: the one of the routine in Hevy, or the default of Settings. */
  fallback: RepRange;
};

/** The exercises of the user's routines that a rep range matters for, by name. */
export async function loadRepRangeExercises(userId: string, folderId: number | null, defaults: RepRange): Promise<RepRangeExercise[]> {
  const [routines, own, info] = await Promise.all([
    listAllRoutines(userId),
    loadRepRanges(userId),
    getDb().from("exercise_info").select("template_id, type").eq("user_id", userId).limit(1000),
  ]);
  const types = new Map((info.data ?? []).map((row) => [String(row.template_id), String(row.type)]));
  const found = new Map<string, RepRangeExercise>();
  for (const routine of routines) {
    if (folderId !== null && routine.folder_id !== folderId) continue;
    for (const { exercise_template_id: templateId, title, sets = [] } of routine.exercises ?? []) {
      if (found.has(templateId) || !takesRepRange(types.get(templateId), sets)) continue;
      found.set(templateId, { templateId, title, custom: own.get(templateId) ?? null, fallback: rangeOfSets(sets) ?? defaults });
    }
  }
  return [...found.values()].sort((a, b) => a.title.localeCompare(b.title, "en"));
}
