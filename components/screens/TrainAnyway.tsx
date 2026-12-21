"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { apiRequest } from "@/lib/client-api";

/** On a rest day: pick a workout of the plan to do today after all. */
export function TrainAnyway({ workouts, fixedDays }: { workouts: readonly { routineId: string; title: string }[]; fixedDays: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (workouts.length === 0) return null;

  async function pick(routineId: string) {
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/day-choice", { method: "POST", body: { choice: "own", routineId } });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOpen(false);
    // From Plan this goes to the targets; on Today it only reloads.
    router.push("/today");
    router.refresh();
  }

  return (
    <>
      <InsetGroup>
        <Row label={<span className="text-accent">Train anyway</span>} onClick={() => setOpen(true)} />
      </InsetGroup>
      <BottomSheet open={open} onClose={() => !busy && setOpen(false)} title="Train today">
        <InsetGroup
          footer={
            fixedDays
              ? "Only changes today. Your other days stay the same."
              : "Only changes today. Your rotation goes on from this workout."
          }
        >
          {workouts.map((workout) => (
            <Row key={workout.routineId} label={workout.title.trim()} disabled={busy} onClick={() => void pick(workout.routineId)} />
          ))}
        </InsetGroup>
        {error !== null ? (
          <p role="alert" className="px-8 pb-4 text-center text-[15px] leading-[20px] text-label">
            {error}
          </p>
        ) : null}
      </BottomSheet>
    </>
  );
}
