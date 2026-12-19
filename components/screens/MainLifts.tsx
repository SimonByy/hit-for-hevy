"use client";

import { useMemo } from "react";
import { Sparkline } from "@/components/charts/Chart";
import { ChangePill } from "@/components/ui/ChangePill";
import { formatDay, formatKg, formatPercent, formatSet, toUnit } from "@/lib/progress-format";
import { updateFilters } from "@/lib/progress-store";
import { liftPeriods, liftWeeks, muscleOf, MUSCLE_COLOR, type LiftMeasure, type Muscle } from "@/lib/stats";
import type { WeightUnit } from "@/lib/units";
import type { ProgressData } from "@/lib/workouts-server";

/** "+2.5 kg", "−1 rep", or "Same". */
function changeText(change: number, measure: LiftMeasure, unit: WeightUnit): string {
  const size = measure === "reps" ? Math.abs(change) : Math.round(Math.abs(toUnit(change, unit)) * 10) / 10;
  if (size === 0) return "Same";
  const word = measure === "reps" ? (size === 1 ? "rep" : "reps") : unit;
  return `${change > 0 ? "+" : "−"}${size} ${word}`;
}

type Line = { id: string; title: string; detail: string; scores: readonly number[]; change: string | null; up: boolean };

/**
 * The one place for detail under the weekly charts: the main lifts over the whole period, or in the week
 * that was tapped in the chart. Tap a lift for its own chart.
 */
export function MainLifts({
  data,
  ids,
  from,
  week,
  onWholePeriod,
}: {
  data: ProgressData;
  ids: readonly string[];
  /** First day of the period, null = everything. */
  from: string | null;
  /** The Monday of the tapped week. */
  week: string | null;
  onWholePeriod: () => void;
}) {
  const { unit, workouts, exercises } = data;
  const lines = useMemo((): Line[] => {
    if (week !== null) {
      return liftWeeks(workouts, exercises, ids, week).map(({ id, title, best, change, measure }) => ({
        id,
        title,
        detail: formatSet(best, unit),
        scores: [],
        change: change === null ? null : changeText(change, measure, unit),
        up: change !== null && change > 1e-9,
      }));
    }
    return liftPeriods(workouts, exercises, ids, from).map(({ id, title, scores, measure }) => {
      const first = scores[0] as number;
      const last = scores[scores.length - 1] as number;
      return {
        id,
        title,
        detail: measure === "reps" ? `${last} reps` : `${formatKg(last, unit)} ${unit}`,
        scores,
        change: scores.length < 2 ? null : formatPercent((last / first - 1) * 100),
        up: last > first + 1e-9,
      };
    });
  }, [workouts, exercises, ids, from, week, unit]);

  return (
    <section aria-label="Your main lifts" className="mx-4 mb-6">
      <div className="flex min-h-[44px] items-center justify-between gap-3 px-1">
        <div aria-live="polite" className="pb-1">
          <h2 className="text-[20px] leading-[25px] font-semibold text-label">Your main lifts</h2>
          {week !== null ? <p className="text-[13px] leading-[18px] text-secondary">Week of {formatDay(week)}</p> : null}
        </div>
        {week !== null ? (
          <button type="button" onClick={onWholePeriod} className="h-11 shrink-0 text-[15px] text-accent active:opacity-60">
            Whole period
          </button>
        ) : null}
      </div>
      <div className="inset-group overflow-hidden rounded-[14px] bg-group">
        {lines.length === 0 ? (
          <p className="px-4 py-3 text-[15px] text-secondary">None of your main lifts {week === null ? "in this period" : "this week"}.</p>
        ) : null}
        {lines.map(({ id, title, detail, scores, change, up }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              updateFilters({ type: "exercise", id });
              window.scrollTo({ top: 0 });
            }}
            className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-fill"
          >
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15px] leading-[19px] font-medium text-label">{title}</span>
              <span className="tnum mt-0.5 block text-[13px] leading-[17px] text-secondary">{detail}</span>
            </span>
            {week === null ? <Sparkline values={scores} color={MUSCLE_COLOR[muscleOf(exercises[id]?.muscle ?? "other")]} /> : null}
            {change === null ? <span className="w-12 text-right text-[13px] text-secondary">–</span> : <ChangePill text={change} up={up} />}
          </button>
        ))}
      </div>
      <p className="px-4 pt-2 text-[13px] leading-[18px] text-secondary">
        {week === null
          ? "Growth in est. 1RM. Tap a week in the chart to see only that week."
          : "Best set, and the change in est. 1RM against the week before."}
      </p>
    </section>
  );
}

/** How each muscle group grew in strength. Tap one to open it. */
export function MuscleTiles({ changes }: { changes: readonly { muscle: Muscle; percent: number }[] }) {
  if (changes.length === 0) return null;
  return (
    <section aria-label="Strength per muscle group" className="mx-4 mb-6">
      <h2 className="px-1 pb-2 text-[20px] leading-[25px] font-semibold text-label">Strength per muscle group</h2>
      <div className="grid grid-cols-3 gap-2">
        {changes.map(({ muscle, percent }) => (
          <button
            key={muscle}
            type="button"
            onClick={() => {
              updateFilters({ type: "metric", metric: "e1rm" }, { type: "onlyMuscle", muscle });
              window.scrollTo({ top: 0 });
            }}
            className="rounded-[14px] bg-group px-3 py-3 text-left active:opacity-60"
          >
            <span className="block truncate text-[13px] leading-[17px] font-semibold" style={{ color: MUSCLE_COLOR[muscle] }}>
              {muscle}
            </span>
            <span className="tnum mt-1 block text-[22px] leading-[27px] font-bold text-label">{formatPercent(percent)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
