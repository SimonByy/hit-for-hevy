"use client";

import { useMemo, useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DestructiveButton } from "@/components/ui/DestructiveButton";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { SearchField } from "@/components/ui/SearchField";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { WeightField } from "@/components/ui/WeightField";
import { apiRequest } from "@/lib/client-api";
import { goalNow } from "@/lib/goal-now";
import { formatDay, formatKg, parseWeight, toUnit } from "@/lib/progress-format";
import { reloadProgress } from "@/lib/progress-store";
import { bestOneRepMax, exerciseCounts, lastUsed } from "@/lib/stats";
import type { GoalRow, ProgressData } from "@/lib/workouts-server";

const KINDS = [
  { value: "strength", label: "Strength" },
  { value: "bodyweight", label: "Bodyweight" },
] as const;

/** The weight last used for an exercise, with its date. */
function LastUsed({ data, id }: { data: ProgressData; id: string }) {
  const last = lastUsed(data.workouts, id);
  if (last === null) return null;
  return (
    <span className="block whitespace-nowrap">
      <span className="block text-label">
        {formatKg(last.set[1] ?? 0, data.unit)} {data.unit}
      </span>
      <span className="block text-[13px] leading-[18px]">{formatDay(last.date, last.date.slice(0, 4) !== data.today.slice(0, 4))}</span>
    </span>
  );
}

/** Plain number for an input: no thousands separator. */
const inputText = (kg: number, unit: ProgressData["unit"]) => String(Math.round(toUnit(kg, unit) * 10) / 10);

/** Add a goal, or change or delete one. The start is filled in with today's value and can be changed. */
export function GoalSheet({
  open,
  goal,
  data,
  onClose,
}: {
  open: boolean;
  goal: GoalRow | null;
  data: ProgressData;
  onClose: () => void;
}) {
  const { unit } = data;
  const [kind, setKind] = useState<GoalRow["kind"]>(goal?.kind ?? "strength");
  const [templateId, setTemplateId] = useState<string | null>(goal?.templateId ?? null);
  const [find, setFind] = useState("");
  const [target, setTarget] = useState(goal ? inputText(goal.targetKg, unit) : "");
  /** Null = not touched: follows the current value. */
  const [startText, setStartText] = useState<string | null>(goal ? inputText(goal.startKg, unit) : null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only lifts with an est. 1RM can have a strength goal.
  const lifts = useMemo(
    () =>
      exerciseCounts(data.workouts, data.exercises).filter(
        (exercise) => data.exercises[exercise.id]?.type === "weight_reps" && bestOneRepMax(data.workouts, exercise.id) !== null,
      ),
    [data],
  );
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const found = lifts.filter((lift) => words.every((word) => lift.title.toLowerCase().includes(word))).slice(0, 6);

  const ready = kind === "bodyweight" || templateId !== null;
  const now = ready ? goalNow({ kind, templateId, title: goal?.title ?? "" }, data) : null;
  const start = startText ?? (now?.current != null ? inputText(now.current, unit) : "");

  async function send(run: () => ReturnType<typeof apiRequest>) {
    setBusy(true);
    setError(null);
    const result = await run();
    if (result.ok) await reloadProgress();
    setBusy(false);
    if (result.ok) onClose();
    else setError(result.message);
  }

  function save() {
    // The fields show one decimal; a number that was not touched keeps its exact value.
    const exact = (text: string, kg: number | null | undefined) =>
      kg != null && text === inputText(kg, unit) ? kg : parseWeight(text, unit);
    const targetKg = exact(target, goal?.targetKg);
    const startKg = exact(start, goal ? goal.startKg : now?.current);
    if (targetKg === null) return setError("Enter your target.");
    if (startKg === null) return setError("Enter your start.");
    if (Math.abs(targetKg - startKg) < 0.05) return setError("Your target is the same as your start.");
    const numbers = { startKg, targetKg };
    void send(async () => {
      if (goal !== null) return apiRequest(`/api/goals/${goal.id}`, { method: "PUT", body: numbers });
      if (kind === "strength") {
        return apiRequest("/api/goals", { method: "POST", body: { kind, templateId, title: now?.title ?? "", ...numbers } });
      }
      if (now?.current == null) {
        const logged = await apiRequest("/api/bodyweight", { method: "PUT", body: { date: data.today, weightKg: startKg } });
        if (!logged.ok) return logged;
      }
      return apiRequest("/api/goals", { method: "POST", body: { kind, ...numbers } });
    });
  }

  return (
    <BottomSheet open={open} onClose={() => !busy && onClose()} title={goal ? `${now?.title ?? ""} goal` : "Add goal"}>
      {goal === null ? (
        <div className="mx-4 mb-4">
          <SegmentedControl
            label="Type of goal"
            options={KINDS}
            value={kind}
            onChange={(next) => {
              setKind(next);
              setStartText(null);
              setError(null);
            }}
          />
        </div>
      ) : null}

      {!ready ? (
        <>
          <div className="mx-4 mb-3">
            <SearchField value={find} onChange={setFind} placeholder="Search exercise" />
          </div>
          <InsetGroup>
            {found.length === 0 ? (
              <Row label={lifts.length === 0 ? "Log a workout with weights in Hevy first." : "No lift with that name."} />
            ) : null}
            {found.map((lift) => (
              <Row
                key={lift.id}
                label={lift.title}
                value={<LastUsed data={data} id={lift.id} />}
                onClick={() => setTemplateId(lift.id)}
              />
            ))}
          </InsetGroup>
        </>
      ) : (
        <>
          {kind === "strength" && goal === null ? (
            <InsetGroup>
              <Row
                label={now?.title ?? ""}
                value={<span className="text-accent">Change</span>}
                onClick={() => {
                  setTemplateId(null);
                  setStartText(null);
                }}
              />
            </InsetGroup>
          ) : null}
          <InsetGroup
            footer={
              kind === "strength"
                ? `Your best est. 1RM so far is ${now?.current == null ? "not known" : `${formatKg(now.current, unit)} ${unit}`}. The bar runs from start to target.`
                : now?.current == null
                  ? "Start is your weight today. It is logged for you as well."
                  : "Follows the bodyweight you log. The bar runs from start to target."
            }
          >
            <WeightField label="Target" value={target} onChange={setTarget} unit={unit} />
            <WeightField label="Start" value={start} onChange={setStartText} unit={unit} />
          </InsetGroup>
          {error !== null ? (
            <p role="alert" className="px-8 pb-4 text-center text-[15px] leading-[20px] text-label">
              {error}
            </p>
          ) : null}
          <div className="px-4">
            <PrimaryButton onClick={save} disabled={busy}>
              {goal ? "Save" : "Add goal"}
            </PrimaryButton>
            {goal !== null ? (
              <div className="pt-3">
                <DestructiveButton
                  onClick={() =>
                    asking ? void send(() => apiRequest(`/api/goals/${goal.id}`, { method: "DELETE" })) : setAsking(true)
                  }
                  disabled={busy}
                >
                  {asking ? "Tap again to delete" : "Delete goal"}
                </DestructiveButton>
              </div>
            ) : null}
          </div>
        </>
      )}
    </BottomSheet>
  );
}
