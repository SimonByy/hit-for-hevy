import { buildTargetNote } from "@/lib/notes";
import type { ExerciseTargets } from "@/lib/targets-server";

/** A target the user changed by hand on Today, before Add to Hevy. Weight in kg; null for bodyweight. */
export type SetEdit = { exercise: number; set: number; weightKg: number | null; reps: number };

export const EDIT_LIMITS = { maxEdits: 300, maxWeightKg: 1000, maxReps: 200 } as const;

export class SetEditError extends Error {
  constructor() {
    super("That change does not fit this routine.");
    this.name = "SetEditError";
  }
}

/**
 * Puts the user's own numbers in place of the computed targets and rebuilds each changed note.
 * An edit must point at a set that exists and match its kind (a weight for weighted lifts, none for
 * bodyweight); timed and distance exercises take no edits.
 */
export function applySetEdits(
  exercises: ExerciseTargets[],
  edits: readonly SetEdit[],
  unit: "kg" | "lb",
  style?: string,
): ExerciseTargets[] {
  if (edits.length === 0) return exercises;
  const result = exercises.map((ex) => ({ ...ex, targets: ex.targets.map((t) => ({ ...t })) }));
  const touched = new Set<number>();
  for (const edit of edits) {
    const ex = result[edit.exercise];
    const target = ex?.targets[edit.set];
    if (!ex || !target || ex.kind === "skip") throw new SetEditError();
    if ((ex.kind === "weight") !== (edit.weightKg !== null)) throw new SetEditError();
    // Advice on warm-ups was turned off after this change was made.
    if (target.reason === "own_warmup") continue;
    target.target = { weightKg: edit.weightKg, reps: edit.reps };
    target.edited = true;
    touched.add(edit.exercise);
  }
  for (const i of touched) {
    const ex = result[i] as ExerciseTargets;
    ex.note = buildTargetNote(ex.targets, unit, style);
  }
  return result;
}
