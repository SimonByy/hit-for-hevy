"use client";

import { TodayTargets } from "@/components/screens/TodayTargets";
import type { ExerciseTargets } from "@/lib/targets-server";

const bench: ExerciseTargets = {
  index: 0,
  title: "Bench Press",
  templateId: "bench",
  kind: "weight",
  stepKg: 2.5,
  customReps: null,
  defaultReps: { min: 6, max: 8 },
  targets: [
    { type: "normal", label: "Set 1", basis: { weightKg: 80, reps: 6 }, target: { weightKg: 80, reps: 7 }, reason: "plus_one" },
  ],
  explanation: "One more rep.",
  note: "Set 1: 80 x 7",
};

export function TargetsDemo() {
  return <TodayTargets routineId="demo" title="Upper" unit="kg" defaultStepKg={2.5} exercises={[bench]} initialBackupId={null} />;
}
