"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { FILTER_KEY } from "@/lib/progress-store";
import { apiRequest } from "@/lib/client-api";
import type { Goal } from "@/lib/viewer-types";
import { stepForUnit, weightStepBounds, weightStepDisplay, weightStepKgFromDisplay, type WeightUnit } from "@/lib/units";
import { readLookCookie, readThemeCookie, setLookPreference, setThemePreference, subscribeTheme } from "@/lib/theme-client";
import type { Look, Theme } from "@/lib/theme";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DestructiveButton } from "@/components/ui/DestructiveButton";
import { NoteStyle, sampleLine } from "@/components/screens/NoteStyle";
import { Fold } from "@/components/ui/Fold";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stepper } from "@/components/ui/Stepper";
import { StatusDot } from "@/components/ui/StatusDot";
import { Switch } from "@/components/ui/Switch";

type SettingsInitial = {
  goal: Goal | null;
  unit: WeightUnit;
  rep_min: number;
  rep_max: number;
  weight_step_kg: number;
  advise_warmups: boolean;
  note_style: string;
};

type Patch = {
  goal?: Goal;
  unit?: WeightUnit;
  rep_min?: number;
  rep_max?: number;
  weight_step_kg?: number;
  advise_warmups?: boolean;
  note_style?: string;
};

const GOALS = [
  { value: "cut", label: "Cut" },
  { value: "maintain", label: "Maintain" },
  { value: "bulk", label: "Bulk" },
] as const satisfies readonly { value: Goal; label: string }[];

const UNITS = [
  { value: "kg", label: "kg" },
  { value: "lb", label: "lb" },
] as const satisfies readonly { value: WeightUnit; label: string }[];

const APPEARANCES = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const satisfies readonly { value: Theme; label: string }[];

const STYLES = [
  { value: "classic", label: "Classic" },
  { value: "glass", label: "Soft glass" },
] as const satisfies readonly { value: Look; label: string }[];

const REP_MAX_LIMIT = 100;
const DEBOUNCE_MS = 400;

/** Settings screen. Every change is saved to the server as soon as it is made. */
export function SettingsForm({
  initial,
  hevyUsername,
  healthSection,
}: {
  initial: SettingsInitial;
  hevyUsername: string | null;
  /** Rendered after Hevy notes (Notifications and Sleep data, built on the server). */
  healthSection?: ReactNode;
}) {
  const [goal, setGoal] = useState<Goal>(initial.goal ?? "maintain");
  const [unit, setUnit] = useState<WeightUnit>(initial.unit);
  const [repMin, setRepMin] = useState(initial.rep_min);
  const [repMax, setRepMax] = useState(initial.rep_max);
  const [stepKg, setStepKg] = useState(initial.weight_step_kg);
  const [adviseWarmups, setAdviseWarmups] = useState(initial.advise_warmups);
  const [noteStyle, setNoteStyle] = useState(initial.note_style);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  // Per device: read from the cookie on the client. The server renders "system".
  const appearance = useSyncExternalStore(subscribeTheme, readThemeCookie, (): Theme => "system");
  const look = useSyncExternalStore(subscribeTheme, readLookCookie, (): Look => "classic");

  // Pending changes are merged and sent together, so a run of stepper taps makes one request.
  const pending = useRef<Patch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
        const body = pending.current;
        pending.current = {};
        if (Object.keys(body).length > 0) {
          void apiRequest("/api/settings", { method: "PUT", body });
        }
      }
    };
  }, []);

  function flush() {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const body = pending.current;
    pending.current = {};
    if (Object.keys(body).length === 0) {
      return;
    }
    apiRequest("/api/settings", { method: "PUT", body }).then((result) => {
      setSaveError(result.ok ? null : result.message);
    });
  }

  function queueSave(patch: Patch, delayMs: number) {
    pending.current = { ...pending.current, ...patch };
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(flush, delayMs);
  }

  function changeGoal(next: Goal) {
    setGoal(next);
    queueSave({ goal: next }, 0);
  }

  function changeUnit(next: WeightUnit) {
    if (next === unit) return;
    setUnit(next);
    // Sent along, so a step that was changed a moment ago is converted too. The server does those per exercise.
    const step = stepForUnit(stepKg, next);
    setStepKg(step);
    queueSave({ unit: next, weight_step_kg: step }, 0);
  }

  function changeRepMin(next: number) {
    setRepMin(next);
    queueSave({ rep_min: next }, DEBOUNCE_MS);
  }

  function changeRepMax(next: number) {
    setRepMax(next);
    queueSave({ rep_max: next }, DEBOUNCE_MS);
  }

  function changeWeightStep(displayValue: number) {
    const kg = weightStepKgFromDisplay(displayValue, unit);
    setStepKg(kg);
    queueSave({ weight_step_kg: kg }, DEBOUNCE_MS);
  }

  function changeAdviseWarmups(next: boolean) {
    setAdviseWarmups(next);
    queueSave({ advise_warmups: next }, 0);
  }

  function changeNoteStyle(next: string) {
    setNoteStyle(next);
    queueSave({ note_style: next }, DEBOUNCE_MS);
  }

  async function onDisconnect() {
    setDisconnecting(true);
    setDisconnectError(null);
    const result = await apiRequest("/api/auth/disconnect", { method: "POST" });
    if (!result.ok) {
      setDisconnectError(result.message);
      setDisconnecting(false);
      return;
    }
    try {
      window.localStorage.removeItem(FILTER_KEY);
    } catch {
      // Nothing was remembered.
    }
    // A full load, so nothing of the deleted data stays in memory.
    window.location.replace("/connect");
  }

  const bounds = weightStepBounds(unit);
  const stepDisplay = weightStepDisplay(stepKg, unit);

  return (
    <>
      <Fold
        title="Appearance"
        summary={`${APPEARANCES.find(({ value }) => value === appearance)?.label}, ${STYLES.find(({ value }) => value === look)?.label}`}
        footer="Applies to this device only."
      >
        <div className="flex flex-col gap-2 px-4 py-3">
          <span className="text-[17px] text-label">Theme</span>
          <SegmentedControl label="Appearance" options={APPEARANCES} value={appearance} onChange={setThemePreference} />
        </div>
        <div className="flex flex-col gap-2 px-4 py-3">
          <span className="text-[17px] text-label">Style</span>
          <SegmentedControl label="Style" options={STYLES} value={look} onChange={setLookPreference} />
        </div>
      </Fold>

      <Fold
        title="Training"
        summary={`${repMin}–${repMax} reps, ${stepDisplay} ${unit}`}
        footer="Used when a routine has no rep range. You can set a different step per exercise later."
      >
        <div className="flex flex-col gap-2 px-4 py-3">
          <span className="text-[17px] text-label">Goal</span>
          <SegmentedControl label="Goal" options={GOALS} value={goal} onChange={changeGoal} />
        </div>
        <div className="flex flex-col gap-2 px-4 py-3">
          <span className="text-[17px] text-label">Units</span>
          <SegmentedControl label="Units" options={UNITS} value={unit} onChange={changeUnit} />
        </div>
        <Row
          label="Rep range from"
          trailing={
            <Stepper
              label="rep range from"
              inputLabel="Rep range from"
              value={repMin}
              min={1}
              max={repMax}
              onChange={changeRepMin}
            />
          }
        />
        <Row
          label="Rep range to"
          trailing={
            <Stepper
              label="rep range to"
              inputLabel="Rep range to"
              value={repMax}
              min={repMin}
              max={REP_MAX_LIMIT}
              onChange={changeRepMax}
            />
          }
        />
        <Row
          label="Weight step"
          trailing={
            <Stepper
              label="weight step"
              inputLabel="Weight step"
              value={stepDisplay}
              min={bounds.min}
              max={bounds.max}
              step={bounds.step}
              decimals={2}
              suffix={unit}
              onChange={changeWeightStep}
            />
          }
        />
      </Fold>

      <Fold
        title="Hevy notes"
        summary={sampleLine(noteStyle, unit)}
        footer="A new look is used the next time you tap Add to Hevy. Already added today? Tap Undo there first. Your own notes in Hevy always stay."
      >
        <Row
          label="Advise warm-ups"
          trailing={<Switch label="Advise warm-ups" checked={adviseWarmups} onChange={changeAdviseWarmups} />}
        />
        <NoteStyle value={noteStyle} unit={unit} warmups={adviseWarmups} onChange={changeNoteStyle} />
      </Fold>

      {healthSection}

      {saveError !== null ? (
        <InsetGroup>
          <Row label={saveError} />
        </InsetGroup>
      ) : null}

      <Fold title="Account" summary={hevyUsername ?? "Not connected"}>
        <Row
          label="Hevy account"
          value={
            hevyUsername ? (
              <span className="inline-flex items-center gap-2">
                <StatusDot />
                {hevyUsername}
              </span>
            ) : (
              "Not connected"
            )
          }
        />
        <Row label="Disconnect and delete my data" destructive onClick={() => setConfirming(true)} />
      </Fold>

      <p className="px-8 pt-6 text-center text-[13px] leading-[18px] text-secondary">
        Not made by or affiliated with Hevy.
      </p>

      <BottomSheet open={confirming} onClose={() => !disconnecting && setConfirming(false)} title="Disconnect Hevy?">
        <div className="px-4">
        <p className="pb-4 text-center text-[15px] leading-[20px] text-secondary">
          This deletes your settings, plan, goals, bodyweight, workouts and note backups from HIT. Nothing is deleted in Hevy. Targets already in your Hevy notes stay there.
        </p>
        {disconnectError !== null ? <p className="pb-3 text-center text-[15px] text-label">{disconnectError}</p> : null}
        <DestructiveButton onClick={onDisconnect} disabled={disconnecting}>
          Disconnect and delete
        </DestructiveButton>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={disconnecting}
          className="mt-2 flex h-[50px] w-full items-center justify-center rounded-[12px] text-[17px] font-semibold text-accent active:bg-fill disabled:opacity-40"
        >
          Cancel
        </button>
        </div>
      </BottomSheet>
    </>
  );
}
