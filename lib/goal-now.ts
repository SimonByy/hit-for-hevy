import { bestOneRepMax } from "@/lib/stats";
import type { GoalRow, ProgressData } from "@/lib/workouts-server";

/** Name and current value of a goal: the best est. 1RM ever logged, or the latest bodyweight. */
export function goalNow(
  goal: Pick<GoalRow, "kind" | "templateId" | "title">,
  data: Pick<ProgressData, "workouts" | "exercises" | "bodyweight">,
): { title: string; current: number | null } {
  if (goal.kind === "bodyweight") {
    return { title: "Bodyweight", current: data.bodyweight[data.bodyweight.length - 1]?.[1] ?? null };
  }
  const id = goal.templateId ?? "";
  return { title: data.exercises[id]?.title ?? (goal.title || "Exercise"), current: bestOneRepMax(data.workouts, id) };
}
