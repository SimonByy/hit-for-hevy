"use client";

import { Pencil, Plus, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { GoalSheet } from "@/components/screens/GoalSheet";
import { ProgressNotice } from "@/components/screens/ProgressNotice";
import { WeightSheet } from "@/components/screens/WeightSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { goalNow } from "@/lib/goal-now";
import { goalPace } from "@/lib/goal-pace";
import { formatDay, formatKg } from "@/lib/progress-format";
import { updateFilters, useProgress } from "@/lib/progress-store";
import { goalProgress, MUSCLE_COLOR, muscleOf } from "@/lib/stats";
import type { GoalRow, ProgressData } from "@/lib/workouts-server";

const actionClass = "flex min-h-[44px] w-full items-center gap-3 px-4 py-[11px] text-left text-[17px] text-accent active:bg-fill";

export function GoalsScreen() {
  const { data, importing, error } = useProgress();
  /** "new", or the goal being edited. */
  const [editing, setEditing] = useState<GoalRow | "new" | null>(null);
  const [weighing, setWeighing] = useState(false);
  if (data === null) return <ProgressNotice first importing={importing} error={error} />;

  const latest = data.bodyweight[data.bodyweight.length - 1];
  return (
    <>
      <ProgressNotice importing={importing} error={error} />
      <div className="-mx-4">
        {data.goals.map((goal) => (
          <GoalCard key={goal.id} goal={goal} data={data} onEdit={() => setEditing(goal)} />
        ))}
        <InsetGroup
          footer={
            data.goals.length === 0
              ? "A strength goal follows your best est. 1RM in Hevy. A bodyweight goal follows what you log here."
              : undefined
          }
        >
          <button type="button" onClick={() => setEditing("new")} className={actionClass}>
            <Plus size={22} strokeWidth={2} aria-hidden="true" />
            Add goal
          </button>
        </InsetGroup>
        <button
          type="button"
          onClick={() => setWeighing(true)}
          className="mx-auto -mt-2 flex min-h-[44px] items-center gap-2 px-4 text-[15px] text-secondary active:opacity-60"
        >
          <Scale size={16} strokeWidth={2} aria-hidden="true" />
          Log bodyweight
          {latest ? (
            <span className="tnum">
              ({formatKg(latest[1], data.unit)} {data.unit}, {formatDay(latest[0])})
            </span>
          ) : null}
        </button>
      </div>
      <GoalSheet
        key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
        open={editing !== null}
        goal={editing === "new" ? null : editing}
        data={data}
        onClose={() => setEditing(null)}
      />
      <WeightSheet key={weighing ? "open" : "shut"} open={weighing} data={data} onClose={() => setWeighing(false)} />
    </>
  );
}

function GoalCard({ goal, data, onEdit }: { goal: GoalRow; data: ProgressData; onEdit: () => void }) {
  const router = useRouter();
  const { title, current } = useMemo(() => goalNow(goal, data), [goal, data]);
  const { unit } = data;
  const progress = current === null ? 0 : goalProgress(goal.startKg, goal.targetKg, current);
  const percent = Math.floor(progress * 100);
  const left = current === null ? null : Math.abs(goal.targetKg - current);
  const pace = useMemo(() => (progress >= 1 ? null : goalPace(goal, current, data)), [goal, current, data, progress]);
  const metric = goal.kind === "strength" ? "Est. 1RM" : "Now";
  const muscle = goal.templateId === null ? null : muscleOf(data.exercises[goal.templateId]?.muscle ?? "other");

  function openChart() {
    if (goal.kind === "strength" && goal.templateId !== null) {
      updateFilters({ type: "metric", metric: "strength" }, { type: "exercise", id: goal.templateId });
    } else {
      updateFilters({ type: "view", view: "bodyweight" });
    }
    router.push("/progress");
  }

  return (
    <InsetGroup>
      <div className="flex">
        <button type="button" onClick={openChart} className="min-w-0 flex-1 py-3 pl-4 text-left active:opacity-60">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[17px] leading-[22px] font-semibold text-label">{title}</span>
            <span className="tnum shrink-0 text-[20px] leading-[24px] font-bold text-label">{percent}%</span>
          </span>
          <span
            // The percentage is already in the button's text.
            aria-hidden="true"
            className="mt-2 block h-2.5 overflow-hidden rounded-full bg-fill"
          >
            <span
              className="block h-full rounded-full"
              style={{
                width: `${progress * 100}%`,
                background: progress >= 1 ? "var(--success)" : muscle === null ? "var(--accent)" : MUSCLE_COLOR[muscle],
              }}
            />
          </span>
          <span className="tnum mt-2 flex justify-between gap-3 text-[13px] leading-[18px] text-secondary">
            <span>
              {current === null ? "No data yet" : `${metric} ${formatKg(current, unit)}`} → {formatKg(goal.targetKg, unit)} {unit}
            </span>
            <span>{progress >= 1 ? "Reached" : left === null ? "" : `${formatKg(left, unit)} ${unit} to go`}</span>
          </span>
          {pace !== null ? <span className="mt-1.5 block text-[15px] leading-[20px] text-label">At this pace {pace}</span> : null}
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${title} goal`}
          className="flex w-12 shrink-0 items-center justify-center text-secondary active:opacity-50"
        >
          <Pencil size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </InsetGroup>
  );
}
