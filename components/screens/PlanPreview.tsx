"use client";

import { useState } from "react";
import { TargetRow } from "@/components/screens/TodayTargets";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { ExerciseTargets } from "@/lib/targets-server";
import type { WeightUnit } from "@/lib/units";

type Plan = "rough" | "good";

const OPTIONS = [
  { value: "rough", label: "Rough night" },
  { value: "good", label: "Good night" },
] as const;

/**
 * The two plans for a later day: Rough night keeps every lift at last time, Good night goes one step
 * further. Read only: the plan goes into Hevy on the day itself.
 */
export function PlanPreview({
  rough,
  good,
  unit,
  dayWord,
}: {
  rough: ExerciseTargets[];
  good: ExerciseTargets[];
  unit: WeightUnit;
  dayWord: string;
}) {
  const [plan, setPlan] = useState<Plan>("good");
  const exercises = plan === "rough" ? rough : good;
  const hasTargets = exercises.some((e) => e.kind !== "skip" && e.targets.some((t) => t.target !== null));

  return (
    <>
      <div className="mx-4 mb-2">
        <SegmentedControl label="Plan" options={OPTIONS} value={plan} onChange={setPlan} />
      </div>
      <p className="px-8 pb-5 text-[13px] leading-[18px] text-secondary">
        {plan === "rough" ? "Same as last time on every lift." : "One step further than last time."} You can add the plan to Hevy{" "}
        {dayWord === "tomorrow" ? "tomorrow" : `on ${dayWord}`}.
      </p>
      {exercises.map((exercise, i) => (
        <InsetGroup key={`${i}-${exercise.templateId}`}>
          <div className="flex min-h-[44px] items-center px-4 py-[11px] text-[17px] font-semibold text-label">{exercise.title}</div>
          {exercise.kind === "skip" ? (
            <div className="flex min-h-[44px] items-center px-4 py-[11px] text-[17px] text-secondary">
              No targets for timed, distance or assisted exercises
            </div>
          ) : (
            exercise.targets.map((target, j) => (target.reason === "own_warmup" ? null : <TargetRow key={j} target={target} unit={unit} />))
          )}
        </InsetGroup>
      ))}
      {!hasTargets ? (
        <p className="px-8 pb-6 text-center text-[13px] leading-[18px] text-secondary">
          No history yet for this routine. Log it once in Hevy first.
        </p>
      ) : null}
    </>
  );
}
