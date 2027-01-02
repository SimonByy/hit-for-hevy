"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { RepRangeGroup, useRepRanges } from "@/components/screens/RepRange";
import { SyncButton } from "@/components/screens/SyncButton";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { Stepper } from "@/components/ui/Stepper";
import { apiRequest } from "@/lib/client-api";
import { EDIT_LIMITS } from "@/lib/edits";
import { HEVY_WAIT_MS, hevyWaitStep, waitClock } from "@/lib/hevy-wait";
import { formatWeight } from "@/lib/notes";
import type { SetTarget } from "@/lib/progression";
import type { ExerciseTargets } from "@/lib/targets-server";
import { weightStepBounds, weightStepDisplay, weightStepKgFromDisplay, type WeightUnit } from "@/lib/units";

const DEBOUNCE_MS = 400;
/** Height of the action bar before it has been measured. */
const BAR_FALLBACK_PX = 74;

type Phase = "idle" | "saving" | "waiting" | "added" | "undoing" | "unchanged" | "restored";
type ErrorState = { code: string; message: string };
type ApplyResponse = { status: "unchanged"; backupId: string | null } | { status: "written"; backupId: string };

type TodayTargetsProps = {
  routineId: string;
  title: string;
  unit: WeightUnit;
  defaultStepKg: number;
  exercises: ExerciseTargets[];
  /** Today's backup of this routine, when one exists. Starts the bar in the "Added to Hevy" state. */
  initialBackupId: string | null;
  /** Rendered above the exercises: the sleep rating and the rough-night card. */
  top?: ReactNode;
  /** The day switcher for the middle of the navigation bar. */
  center?: ReactNode;
  /** The user uses the Shortcut (server state), so the sync button shows. */
  shortcutConnected?: boolean;
};

/** A weight with its reps, e.g. "86 × 7", or "12 reps" without (extra) weight. */
function formatValue(weightKg: number | null, reps: number, unit: WeightUnit): string {
  return !weightKg ? `${reps} reps` : `${formatWeight(weightKg, unit)} × ${reps}`;
}

type SetValue = { weightKg: number | null; reps: number };

/**
 * One set: its last result and its target. With onEdit the row is a button that opens the editor;
 * `own` is the user's own number, shown instead of the computed target.
 */
export function TargetRow({
  target,
  unit,
  own,
  onEdit,
}: {
  target: SetTarget;
  unit: WeightUnit;
  own?: SetValue;
  onEdit?: () => void;
}) {
  const shown = own ?? target.target;
  const content = (
    <>
      <div className="min-w-0 flex-1">
        <div className="text-[17px] text-label">{target.label}</div>
        <div className="tnum text-[13px] leading-[16px] text-secondary">
          {target.basis ? `Last ${formatValue(target.basis.weightKg, target.basis.reps, unit)}` : "Last –"}
          {own ? " · your change" : ""}
        </div>
      </div>
      {shown ? (
        <div className="tnum text-[17px] font-semibold text-label">{formatValue(shown.weightKg, shown.reps, unit)}</div>
      ) : (
        <div className="text-[17px] text-secondary">–</div>
      )}
    </>
  );
  if (onEdit === undefined) {
    return <div className="flex min-h-[44px] items-center gap-3 px-4 py-[11px]">{content}</div>;
  }
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`${target.label}: change target`}
      className="flex min-h-[44px] w-full items-center gap-3 px-4 py-[11px] text-left active:bg-fill"
    >
      {content}
    </button>
  );
}

/** Today's routine with the targets per exercise, and the action bar to write them into Hevy. */
export function TodayTargets({
  routineId,
  title,
  unit,
  defaultStepKg,
  exercises,
  initialBackupId,
  top,
  center,
  shortcutConnected = false,
}: TodayTargetsProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>(initialBackupId === null ? "idle" : "added");
  const [backupId, setBackupId] = useState<string | null>(initialBackupId);
  const [error, setError] = useState<ErrorState | null>(null);
  // Hevy's limit was reached: when to try again, and how long that still takes.
  const [retryAt, setRetryAt] = useState(0);
  const [leftMs, setLeftMs] = useState(0);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // The user's own numbers per set ("exercise:set"), used instead of the computed targets on Add to Hevy.
  const [own, setOwn] = useState<Record<string, SetValue>>({});
  const ranges = useRepRanges(setError);
  const [editing, setEditing] = useState<{ exercise: number; set: number } | null>(null);
  const [steps, setSteps] = useState<Record<string, number>>(() =>
    Object.fromEntries(exercises.map((exercise) => [exercise.templateId, exercise.stepKg])),
  );

  // Step changes are merged and sent after a short pause, so a run of stepper taps makes one request per exercise.
  const pending = useRef<Record<string, number>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState(BAR_FALLBACK_PX);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => setBarHeight(bar.offsetHeight));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
        timer.current = null;
        const batch = pending.current;
        pending.current = {};
        sendSteps(batch, () => undefined);
      }
    };
    // Only on unmount: the cleanup flushes whatever is still waiting.
  }, []);

  const bounds = weightStepBounds(unit);
  const hasTargets = exercises.some((exercise) => exercise.targets.some((target) => target.target !== null));
  const open = openIndex === null ? null : (exercises[openIndex] ?? null);
  const editedExercise = editing === null ? null : (exercises[editing.exercise] ?? null);
  const editedSet = editing === null || editedExercise === null ? null : (editedExercise.targets[editing.set] ?? null);
  const editedKey = editing === null ? "" : `${editing.exercise}:${editing.set}`;
  const editedValue: SetValue | null =
    editedSet === null ? null : (own[editedKey] ?? editedSet.target ?? { weightKg: editedExercise?.kind === "weight" ? (editedSet.basis?.weightKg ?? 0) : null, reps: editedSet.basis?.reps ?? 8 });

  function setOwnValue(key: string, value: SetValue | null) {
    setOwn((previous) => {
      const next = { ...previous };
      if (value === null) delete next[key];
      else next[key] = value;
      return next;
    });
    changedPlan();
  }

  /** A changed plan can be added again. */
  function changedPlan() {
    setPhase((current) => (current === "saving" || current === "undoing" ? current : "idle"));
  }

  function stepFor(exercise: ExerciseTargets): number {
    return steps[exercise.templateId] ?? exercise.stepKg;
  }

  function sendSteps(batch: Record<string, number>, onDone: () => void) {
    const entries = Object.entries(batch);
    if (entries.length === 0) {
      onDone();
      return;
    }
    void Promise.all(
      entries.map(([exerciseTemplateId, stepKg]) =>
        apiRequest("/api/exercise-steps", { method: "PUT", body: { exerciseTemplateId, stepKg } }),
      ),
    ).then((results) => {
      const failed = results.find((result) => !result.ok);
      if (failed !== undefined && !failed.ok) {
        setError({ code: failed.code, message: failed.message });
      }
      onDone();
    });
  }

  function flushSteps() {
    timer.current = null;
    const batch = pending.current;
    pending.current = {};
    sendSteps(batch, () => router.refresh());
  }

  function changeStep(templateId: string, displayValue: number) {
    const kg = weightStepKgFromDisplay(displayValue, unit);
    setSteps((previous) => ({ ...previous, [templateId]: kg }));
    pending.current = { ...pending.current, [templateId]: kg };
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(flushSteps, DEBOUNCE_MS);
    changedPlan();
  }

  async function resetStep(templateId: string) {
    delete pending.current[templateId];
    setSteps((previous) => ({ ...previous, [templateId]: defaultStepKg }));
    const result = await apiRequest("/api/exercise-steps", {
      method: "PUT",
      body: { exerciseTemplateId: templateId, stepKg: null },
    });
    if (result.ok) {
      router.refresh();
    } else {
      setError({ code: result.code, message: result.message });
    }
  }

  /** `again` is the one automatic try after Hevy's limit. */
  async function addToHevy(again = false) {
    setPhase("saving");
    setError(null);
    const result = await apiRequest<ApplyResponse>("/api/targets/apply", {
      method: "POST",
      body: {
        routineId,
        edits: Object.entries(own).map(([key, value]) => {
          const [exercise, set] = key.split(":").map(Number);
          return { exercise, set, weightKg: value.weightKg, reps: value.reps };
        }),
      },
    });
    if (!result.ok && result.code === "rate_limited" && !again) {
      setRetryAt(Date.now() + HEVY_WAIT_MS);
      setLeftMs(HEVY_WAIT_MS);
      setPhase("waiting");
      return;
    }
    if (!result.ok) {
      setError({ code: result.code, message: result.message });
      setPhase("idle");
      return;
    }
    if (result.data.status === "unchanged") {
      if (result.data.backupId) {
        setBackupId(result.data.backupId);
        setPhase("added");
      } else {
        setPhase("unchanged");
      }
      return;
    }
    setBackupId(result.data.backupId);
    setPhase("added");
  }

  const checkWait = useEffectEvent(() => {
    const now = Date.now();
    const step = hevyWaitStep(retryAt, now);
    if (step === "wait") setLeftMs(retryAt - now);
    else if (step === "retry") void addToHevy(true);
    else setPhase("idle");
  });

  // The clock decides, not the number of ticks: a locked phone stops the timer.
  useEffect(() => {
    if (phase !== "waiting") return;
    const tick = setInterval(() => checkWait(), 1000);
    return () => clearInterval(tick);
  }, [phase]);

  async function undo() {
    if (backupId === null) {
      return;
    }
    setPhase("undoing");
    setError(null);
    const result = await apiRequest<{ status: "undone" }>("/api/targets/undo", {
      method: "POST",
      body: { backupId },
    });
    if (!result.ok) {
      setError({ code: result.code, message: result.message });
      if (result.code === "undo_expired" || result.code === "undo_stale") {
        setBackupId(null);
        setPhase("idle");
      } else {
        setPhase("added");
      }
      return;
    }
    setBackupId(null);
    setPhase("restored");
  }

  let bar: ReactNode;
  if (phase === "added" || phase === "undoing") {
    bar = (
      <div className="glassy flex h-[50px] items-center justify-between gap-3 glass:rounded-full glass:px-4">
        <span role="status" className="text-[17px] text-label">Added to Hevy</span>
        <button
          type="button"
          onClick={undo}
          disabled={phase === "undoing"}
          className="flex min-h-[44px] items-center px-2 text-[17px] font-semibold text-accent disabled:opacity-40"
        >
          Undo
        </button>
      </div>
    );
  } else if (phase === "waiting") {
    bar = (
      <div className="glassy flex h-[50px] items-center justify-between gap-3 glass:rounded-full glass:px-4">
        <span className="tnum text-[17px] text-label">Trying again in {waitClock(leftMs)}</span>
        <button
          type="button"
          onClick={() => setPhase("idle")}
          className="flex min-h-[44px] items-center px-2 text-[17px] font-semibold text-accent"
        >
          Cancel
        </button>
      </div>
    );
  } else if (phase === "unchanged") {
    bar = (
      <div className="glassy flex h-[50px] items-center glass:rounded-full glass:px-5">
        <span role="status" className="text-[17px] text-label">Already in Hevy</span>
      </div>
    );
  } else if (phase === "restored") {
    bar = (
      <div className="glassy flex items-center gap-3 glass:rounded-full glass:pl-5">
        <span role="status" className="shrink-0 text-[15px] text-secondary">Notes restored</span>
        <div className="min-w-0 flex-1">
          <PrimaryButton onClick={() => void addToHevy()} disabled={!hasTargets}>
            Add to Hevy
          </PrimaryButton>
        </div>
      </div>
    );
  } else {
    bar = (
      <PrimaryButton onClick={() => void addToHevy()} disabled={!hasTargets || phase === "saving"}>
        {phase === "saving" ? "Adding…" : "Add to Hevy"}
      </PrimaryButton>
    );
  }

  return (
    <LargeTitlePage title={title} center={center} left={<SyncButton connected={shortcutConnected} />} right={<SettingsLink />}>
      {top}
      {exercises.map((exercise, i) => (
        <InsetGroup key={`${i}-${exercise.templateId}`}>
          <button
            type="button"
            onClick={() => setOpenIndex(i)}
            className="flex min-h-[44px] w-full items-center gap-3 px-4 py-[11px] text-left text-[17px] font-semibold text-label active:bg-fill"
          >
            <span className="min-w-0 flex-1">{exercise.title}</span>
            <Info size={18} strokeWidth={2} className="shrink-0 text-secondary" aria-hidden="true" />
            <span className="sr-only">How the targets are set</span>
          </button>
          {exercise.kind === "skip" ? (
            <div className="flex min-h-[44px] items-center px-4 py-[11px] text-[17px] text-secondary">
              No targets for timed, distance or assisted exercises
            </div>
          ) : (
            exercise.targets.map((target, j) =>
              target.reason === "own_warmup" ? null : (
                <TargetRow
                  key={j}
                  target={target}
                  unit={unit}
                  own={own[`${i}:${j}`]}
                  onEdit={() => setEditing({ exercise: i, set: j })}
                />
              ),
            )
          )}
        </InsetGroup>
      ))}

      {!hasTargets ? (
        <p className="px-8 pb-6 text-center text-[13px] leading-[18px] text-secondary">
          No history yet for this routine. Log it once in Hevy first.
        </p>
      ) : null}

      <div aria-hidden="true" style={{ height: barHeight }} />

      <div
        ref={barRef}
        className="bottom-fade fixed inset-x-0 bottom-[var(--tabs)] z-30 border-t-[0.5px] border-separator bg-app px-4 pt-3 pb-3 glass:border-0 glass:px-5 glass:pb-1"
      >
        {error !== null ? (
          <p role="alert" className="glassy pb-2 text-[15px] leading-[20px] text-label glass:mb-2 glass:rounded-[22px] glass:px-4 glass:pt-2">
            {error.message}
            {error.code === "hevy_disconnected" ? (
              <>
                <Link href="/connect" className="flex min-h-[44px] items-center text-accent">
                  Sign in with Hevy
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
        {phase === "waiting" ? (
          <p role="status" className="glassy pb-2 text-[15px] leading-[20px] text-label glass:mb-2 glass:rounded-[22px] glass:px-4 glass:pt-2">
            Hevy takes no more changes right now. Keep this screen open and we add your targets in a few minutes.
          </p>
        ) : null}
        {bar}
      </div>

      <BottomSheet
        open={editing !== null && editedSet !== null}
        onClose={() => setEditing(null)}
        title={editedExercise && editedSet ? `${editedExercise.title}, ${editedSet.label}` : ""}
      >
        {editedExercise !== null && editedSet !== null && editedValue !== null ? (
          <>
            <p className="px-4 pb-4 text-[15px] leading-[20px] text-secondary">
              {editedSet.basis ? `Last time ${formatValue(editedSet.basis.weightKg, editedSet.basis.reps, unit)}. ` : ""}
              Change it if today calls for something else. It goes into Hevy when you tap Add to Hevy.
            </p>
            <InsetGroup>
              {editedExercise.kind === "weight" && editedValue.weightKg !== null ? (
                <Row
                  label="Weight"
                  trailing={
                    <Stepper
                      label="weight"
                      inputLabel="Weight"
                      value={weightStepDisplay(editedValue.weightKg, unit)}
                      min={0}
                      max={weightStepDisplay(EDIT_LIMITS.maxWeightKg, unit)}
                      step={weightStepDisplay(stepFor(editedExercise), unit)}
                      decimals={2}
                      suffix={unit}
                      onChange={(display) =>
                        setOwnValue(editedKey, { ...editedValue, weightKg: weightStepKgFromDisplay(display, unit) })
                      }
                    />
                  }
                />
              ) : null}
              <Row
                label="Reps"
                trailing={
                  <Stepper
                    label="reps"
                    inputLabel="Reps"
                    value={editedValue.reps}
                    min={1}
                    max={EDIT_LIMITS.maxReps}
                    onChange={(reps) => setOwnValue(editedKey, { ...editedValue, reps })}
                  />
                }
              />
            </InsetGroup>
            {own[editedKey] !== undefined ? (
              <InsetGroup>
                <Row label={<span className="text-accent">Use the suggested target</span>} onClick={() => setOwnValue(editedKey, null)} />
              </InsetGroup>
            ) : null}
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet open={open !== null} onClose={() => setOpenIndex(null)} title={open?.title ?? ""}>
        {open !== null ? (
          <>
            <p className="px-4 pb-4 text-[15px] leading-[20px] text-secondary">{open.explanation}</p>
            {open.kind === "weight" ? (
              <RepRangeGroup
                custom={ranges.customOf(open.templateId, open.customReps)}
                fallback={open.defaultReps}
                onChange={(range) => {
                  ranges.change(open.templateId, range);
                  changedPlan();
                }}
              />
            ) : null}
            {open.kind !== "skip" ? (
              <InsetGroup header="Weight step">
                <Row
                  label="Weight step"
                  trailing={
                    <Stepper
                      label="weight step"
                      inputLabel="Weight step"
                      value={weightStepDisplay(stepFor(open), unit)}
                      min={bounds.min}
                      max={bounds.max}
                      step={bounds.step}
                      decimals={2}
                      suffix={unit}
                      onChange={(value) => changeStep(open.templateId, value)}
                    />
                  }
                />
                <Row
                  label={`Use default (${weightStepDisplay(defaultStepKg, unit)} ${unit})`}
                  onClick={() => resetStep(open.templateId)}
                />
              </InsetGroup>
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </LargeTitlePage>
  );
}
