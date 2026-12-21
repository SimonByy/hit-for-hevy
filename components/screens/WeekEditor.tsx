"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { apiRequest } from "@/lib/client-api";
import { weekdayName } from "@/lib/dates";
import type { Slot } from "@/lib/rotation";

const REST: Slot = { routineId: null, title: "" };

/** Fixed days: a workout or rest for each weekday. Tap a day to change it; every change is saved at once. */
export function WeekEditor({ routines, week: stored }: { routines: readonly { id: string; title: string }[]; week: readonly Slot[] }) {
  const router = useRouter();
  const [base, setBase] = useState(stored);
  const [week, setWeek] = useState<readonly Slot[]>(stored);
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New data from the server, for example after another folder was picked.
  if (stored !== base) {
    setBase(stored);
    setWeek(stored);
  }

  async function pick(slot: Slot) {
    if (saving || editing === null) return;
    const previous = week;
    const next = week.map((old, i) => (i === editing ? slot : old));
    setEditing(null);
    setError(null);
    setWeek(next);
    setSaving(true);
    const result = await apiRequest("/api/rotation", { method: "PUT", body: { week: next.map(({ routineId }) => routineId) } });
    setSaving(false);
    if (result.ok) {
      router.refresh();
    } else {
      setWeek(previous);
      setError(result.message);
    }
  }

  const current = editing === null ? null : (week[editing] ?? REST);
  return (
    <>
      <InsetGroup header="Fixed days" footer="The same every week. A missed day doesn't move the others.">
        {week.map((slot, i) => (
          <Row
            key={i}
            label={weekdayName(i + 1)}
            value={slot.routineId === null ? "Rest day" : <span className="text-label">{slot.title.trim()}</span>}
            chevron
            onClick={() => setEditing(i)}
          />
        ))}
      </InsetGroup>
      {error !== null ? (
        <p role="alert" className="px-8 pb-6 text-center text-[15px] leading-[20px] text-label">
          {error}
        </p>
      ) : null}
      <BottomSheet open={editing !== null} onClose={() => setEditing(null)} title={editing === null ? "" : weekdayName(editing + 1)}>
        <InsetGroup>
          {routines.map((routine) => (
            <Row
              key={routine.id}
              label={routine.title.trim()}
              checked={current?.routineId === routine.id}
              disabled={saving}
              onClick={() => void pick({ routineId: routine.id, title: routine.title })}
            />
          ))}
          <Row label="Rest day" checked={current?.routineId === null} disabled={saving} onClick={() => void pick(REST)} />
        </InsetGroup>
      </BottomSheet>
    </>
  );
}
