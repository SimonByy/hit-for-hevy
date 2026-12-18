"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WEEKDAY_NAMES, weekdayName } from "@/lib/dates";
import { apiRequest } from "@/lib/client-api";
import { setScheduleDay, type ScheduleDay } from "@/lib/schedule";
import { BottomBar } from "@/components/ui/BottomBar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";

type Routine = { id: string; title: string };

type ScheduleEditorProps = {
  /** onboarding: edits stay local until Continue. plan: every change is saved at once. */
  mode: "onboarding" | "plan";
  folderId: number | null;
};

/** Seven weekday rows. Tapping a row picks the routine for that day, or Rest. */
export function ScheduleEditor({ mode, folderId }: ScheduleEditorProps) {
  const router = useRouter();
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [days, setDays] = useState<ScheduleDay[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [continuing, setContinuing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const routinesPath = folderId === null ? "/api/hevy/routines" : `/api/hevy/routines?folderId=${folderId}`;
    Promise.all([
      apiRequest<{ routines: Routine[] }>(routinesPath),
      apiRequest<{ days: ScheduleDay[] }>("/api/schedule"),
    ]).then(([routineResult, scheduleResult]) => {
      if (cancelled) {
        return;
      }
      if (!routineResult.ok) {
        setLoadError(routineResult.message);
        return;
      }
      if (!scheduleResult.ok) {
        setLoadError(scheduleResult.message);
        return;
      }
      setRoutines(routineResult.data.routines);
      setDays(scheduleResult.data.days);
    });
    return () => {
      cancelled = true;
    };
  }, [folderId, reloadKey]);

  function retry() {
    setLoadError(null);
    setRoutines(null);
    setDays(null);
    setReloadKey((key) => key + 1);
  }

  async function choose(weekday: number, routine: Routine | null) {
    if (days === null) {
      return;
    }
    const previous = days;
    const next = setScheduleDay(
      days,
      weekday,
      routine === null ? null : { routine_id: routine.id, routine_title: routine.title },
    );
    setEditing(null);
    setSaveError(null);
    setDays(next);
    if (mode === "plan") {
      const result = await apiRequest("/api/schedule", { method: "PUT", body: { days: next } });
      if (!result.ok) {
        setDays(previous);
        setSaveError(result.message);
      }
    }
  }

  async function onContinue() {
    if (days === null || days.length === 0) {
      return;
    }
    setContinuing(true);
    setSaveError(null);
    const scheduleResult = await apiRequest("/api/schedule", { method: "PUT", body: { days } });
    if (!scheduleResult.ok) {
      setSaveError(scheduleResult.message);
      setContinuing(false);
      return;
    }
    // Next keeps this page's state when you navigate away and come back (Activity): reset it.
    setContinuing(false);
    router.push("/onboarding/health");
  }

  if (loadError !== null) {
    return (
      <InsetGroup>
        <Row label={loadError} />
        <Row label="Try again" onClick={retry} />
      </InsetGroup>
    );
  }

  if (routines === null || days === null) {
    return (
      <InsetGroup>
        <Row
          label={
            <span className="flex items-center gap-3">
              <Spinner />
              Loading routines…
            </span>
          }
        />
      </InsetGroup>
    );
  }

  const editingDay = editing === null ? null : days.find((day) => day.weekday === editing) ?? null;
  const trainingDays = days.length;

  return (
    <>
      <InsetGroup
        header={mode === "plan" ? "Week" : undefined}
        footer={
          routines.length === 0
            ? "This folder has no routines. Add routines to it in Hevy, then try again."
            : "A day without a routine is a rest day."
        }
      >
        {WEEKDAY_NAMES.map((name, index) => {
          const weekday = index + 1;
          const day = days.find((candidate) => candidate.weekday === weekday);
          return (
            <Row
              key={weekday}
              label={name}
              value={day ? day.routine_title : "Rest"}
              chevron
              onClick={() => setEditing(weekday)}
            />
          );
        })}
      </InsetGroup>

      {saveError !== null ? (
        <InsetGroup>
          <Row label={saveError} />
        </InsetGroup>
      ) : null}

      <BottomSheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === null ? "" : weekdayName(editing)}
      >
        <InsetGroup>
          <Row label="Rest" checked={editingDay === null} onClick={() => choose(editing ?? 1, null)} />
          {routines.map((routine) => (
            <Row
              key={routine.id}
              label={routine.title}
              checked={editingDay?.routine_id === routine.id}
              onClick={() => choose(editing ?? 1, routine)}
            />
          ))}
        </InsetGroup>
      </BottomSheet>

      {mode === "onboarding" ? (
        <BottomBar>
          <PrimaryButton onClick={onContinue} disabled={trainingDays === 0 || continuing}>
            Continue
          </PrimaryButton>
        </BottomBar>
      ) : null}
    </>
  );
}
