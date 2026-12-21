import type { LoggedExercise, LoggedSet } from "@/lib/stats";
import type { SetTarget } from "@/lib/progression";
import type { ExerciseTargets } from "@/lib/targets-server";

/** One logged work set. hit null = there was no target for it. held = no hit, but as good as last time. */
export type HitSet = { set: LoggedSet; hit: boolean | null; held?: boolean };
export type HitExercise = { title: string; sets: HitSet[]; pr: boolean };
export type Hits = { exercises: HitExercise[]; hit: number; held: number; prs: number; total: number };

/** Pounds are shown with one decimal, so a weight can differ this much from its target and still be the same. */
const SAME_KG = 0.06;

/** A target is hit with at least its weight and its reps, or with more weight: going up always counts, also with fewer reps. */
export function isHit([, kg, reps]: LoggedSet, target: { weightKg: number | null; reps: number }): boolean {
  const weight = kg ?? 0;
  const wanted = target.weightKg ?? 0;
  if (!reps || weight < wanted - SAME_KG) return false;
  return reps >= target.reps || weight > wanted + SAME_KG;
}

/** As good as last time: the target was one step further. After a dip the average was the base, but last time is last time. */
function isHeld(set: LoggedSet, { basis, detail }: SetTarget): boolean {
  return basis !== null && isHit(set, { weightKg: basis.weightKg, reps: detail?.lastReps ?? basis.reps });
}

/**
 * The finished workout in words, best news first: "3 PRs", then "5 targets hit, 5 matched last time". What was
 * less than last time is not counted out loud. headline null = nothing to say beyond that it is done.
 */
export function summaryOf({ prs, hit, held }: Pick<Hits, "prs" | "hit" | "held">): { headline: string | null; rest: string | null } {
  const parts = [
    prs > 0 ? `${prs} ${prs === 1 ? "PR" : "PRs"}` : null,
    hit > 0 ? `${hit} ${hit === 1 ? "target" : "targets"} hit` : null,
    held > 0 ? `${held} ${prs + hit > 0 ? "" : held === 1 ? "set " : "sets "}matched last time` : null,
  ].filter((part) => part !== null);
  return { headline: parts[0] ?? null, rest: parts.slice(1).join(", ") || null };
}

/**
 * The logged work sets next to their targets. Sets are matched by their place: the second work set has the second
 * target, also when it was marked as a failure set only in the gym. Warm-ups and planned sets that were not done
 * don't count. Exercises without reps, like a plank, are only listed by name. `records` has the ids of the
 * exercises with a new best.
 */
export function compareWithTargets(
  logged: readonly LoggedExercise[],
  targets: readonly ExerciseTargets[],
  records: ReadonlySet<string> = new Set(),
): Hits {
  const counted = new Set<string>();
  const used = new Set<number>();
  const exercises = logged.map((exercise) => {
    const at = targets.findIndex((candidate, i) => !used.has(i) && candidate.templateId === exercise.id);
    if (at >= 0) used.add(at);
    const planned = (targets[at]?.targets ?? []).filter((target) => target.type !== "warmup");
    const sets = exercise.sets
      .filter(([kind, , reps]) => kind !== "w" && reps !== null)
      .map((set, i): HitSet => {
        const plan = planned[i];
        if (!plan?.target) return { set, hit: null };
        if (isHit(set, plan.target)) return { set, hit: true };
        return isHeld(set, plan) ? { set, hit: false, held: true } : { set, hit: false };
      });
    // The same exercise twice in one workout is one record.
    const pr = records.has(exercise.id) && !counted.has(exercise.id);
    counted.add(exercise.id);
    return { title: exercise.title, sets, pr };
  });
  const judged = exercises.flatMap((exercise) => exercise.sets).filter((set) => set.hit !== null);
  return {
    exercises,
    hit: judged.filter((set) => set.hit).length,
    held: judged.filter((set) => set.held).length,
    prs: exercises.filter((exercise) => exercise.pr).length,
    total: judged.length,
  };
}
