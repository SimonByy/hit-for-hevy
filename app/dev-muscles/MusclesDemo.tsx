"use client";

import { MusclesView } from "@/components/screens/MusclesScreen";
import type { ExerciseInfos, LoggedSet } from "@/lib/stats";

const NOW = "2026-12-27T12:00:00Z";
const info = (title: string, muscle: string, ...secondaryMuscles: string[]) => ({ title, type: "weight_reps", muscle, secondaryMuscles });
const exercises: ExerciseInfos = {
  bench: info("Bench Press (Barbell)", "chest", "triceps", "shoulders"),
  row: info("Bent Over Row (Barbell)", "upper_back", "lats", "biceps"),
  squat: info("Squat (Barbell)", "quadriceps", "glutes", "hamstrings"),
  sled: info("Sled Push", "other"),
};
const workout = (hoursAgo: number, ids: string[], count: number) => {
  const startedAt = new Date(Date.parse(NOW) - hoursAgo * 3_600_000).toISOString();
  const sets: LoggedSet[] = [["w", 20, 8], ...Array.from({ length: count }, () => ["n", 60, 8] as const)];
  return { startedAt, date: startedAt.slice(0, 10), title: "Sample", exercises: ids.map((id) => ({ id, title: exercises[id]?.title ?? id, sets })) };
};
const data = { exercises, timezone: "UTC", workouts: [workout(50, ["squat"], 4), workout(20, ["bench", "sled"], 4), workout(20.5, ["row"], 2)] };

export function MusclesDemo() {
  return (
    <main className="px-4 py-6">
      <MusclesView data={data} now={Date.parse(NOW)} />
    </main>
  );
}
