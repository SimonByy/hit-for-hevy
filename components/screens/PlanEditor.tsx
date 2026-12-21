"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RotationEditor } from "@/components/screens/RotationEditor";
import { WeekEditor } from "@/components/screens/WeekEditor";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { apiRequest } from "@/lib/client-api";
import type { PlanMode, Slot } from "@/lib/rotation";

const MODES = [
  { value: "rotation", label: "Rotation" },
  { value: "week", label: "Fixed days" },
] as const satisfies readonly { value: PlanMode; label: string }[];

type PlanEditorProps = {
  mode: PlanMode;
  routines: readonly { id: string; title: string }[];
  rotation: readonly Slot[];
  week: readonly Slot[];
};

/** A rotation or fixed days. Switching counts at once, and the other one is kept. */
export function PlanEditor({ mode, routines, rotation, week }: PlanEditorProps) {
  const router = useRouter();
  /** The tapped mode, until the server has it. */
  const [asked, setAsked] = useState<PlanMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (asked === mode) setAsked(null);

  async function change(next: PlanMode) {
    if (asked !== null || next === mode) return;
    setAsked(next);
    setError(null);
    const result = await apiRequest("/api/rotation", { method: "PUT", body: { mode: next } });
    if (result.ok) {
      router.refresh();
    } else {
      setAsked(null);
      setError(result.message);
    }
  }

  return (
    <>
      <div className="mx-4 mb-5">
        <SegmentedControl label="Kind of plan" options={MODES} value={asked ?? mode} onChange={(next) => void change(next)} />
        {error !== null ? (
          <p role="alert" className="px-4 pt-3 text-center text-[15px] leading-[20px] text-label">
            {error}
          </p>
        ) : null}
      </div>
      <div className={asked === null ? "" : "opacity-50"} aria-busy={asked !== null}>
        {mode === "week" ? (
          <WeekEditor routines={routines} week={week} />
        ) : (
          <RotationEditor mode="plan" routines={routines} slots={rotation} />
        )}
      </div>
    </>
  );
}
