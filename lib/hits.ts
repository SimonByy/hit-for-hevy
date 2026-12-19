import { estimate1RM, type LoggedExercise, type LoggedSet } from "@/lib/stats";
import type { ExerciseTargets } from "@/lib/targets-server";

/** One logged work set. hit null = there was no target for it. */
export type HitSet = { set: LoggedSet; hit: boolean | null };
export type Hits = { exercises: { title: string; sets: HitSet[] }[]; hit: number; total: number };

/** Pounds are shown with one decimal, so a weight can differ this much from its target and still be the same. */
const SAME_KG = 0.06;

/**
 * A target is hit with at least its weight and its reps. Heavier with fewer reps counts too, when the set was at
 * least as strong (est. 1RM).
 */
export function isHit([, kg, reps]: LoggedSet, target: { weightKg: number | null; reps: number }): boolean {
  const weight = kg ?? 0;
  const wanted = target.weightKg ?? 0;
  if (!reps || weight < wanted - SAME_KG) return false;
  if (reps >= target.reps) return true;
  const done = weight > wanted + SAME_KG ? estimate1RM(weight, reps) : null;
  const asked = estimate1RM(wanted, target.reps);
  return done !== null && asked !== null && done >= asked;
}

/**
 * The logged work sets next to their targets. Sets are matched by their place: the second work set has the second
 * target, also when it was marked as a failure set only in the gym. Warm-ups and planned sets that were not done
 * don't count. Exercises without reps, like a plank, are only listed by name.
 */
export function compareWithTargets(logged: readonly LoggedExercise[], targets: readonly ExerciseTargets[]): Hits {
  const used = new Set<number>();
  const exercises = logged.map((exercise) => {
    const at = targets.findIndex((candidate, i) => !used.has(i) && candidate.templateId === exercise.id);
    if (at >= 0) used.add(at);
    const planned = (targets[at]?.targets ?? []).filter((target) => target.type !== "warmup");
    const sets = exercise.sets
      .filter(([kind, , reps]) => kind !== "w" && reps !== null)
      .map((set, i): HitSet => {
        const target = planned[i]?.target ?? null;
        return { set, hit: target === null ? null : isHit(set, target) };
      });
    return { title: exercise.title, sets };
  });
  const judged = exercises.flatMap((exercise) => exercise.sets).filter((set) => set.hit !== null);
  return { exercises, hit: judged.filter((set) => set.hit).length, total: judged.length };
}
