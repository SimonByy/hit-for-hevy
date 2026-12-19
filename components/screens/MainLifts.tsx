"use client";

import { useMemo } from "react";
import { formatDay, formatKg, formatPercent, formatSet, toUnit } from "@/lib/progress-format";
import { updateFilters } from "@/lib/progress-store";
import { liftPeriods, liftWeeks, type LiftMeasure } from "@/lib/stats";
import type { WeightUnit } from "@/lib/units";
import type { ProgressData } from "@/lib/workouts-server";

const amount = (value: number, measure: LiftMeasure, unit: WeightUnit) =>
  measure === "reps" ? String(value) : formatKg(value, unit);

/** "+2.5 kg", "−1 rep", or "Same". */
function changeText(change: number, measure: LiftMeasure, unit: WeightUnit): string {
  const size = measure === "reps" ? Math.abs(change) : Math.round(Math.abs(toUnit(change, unit)) * 10) / 10;
  if (size === 0) return "Same";
  const word = measure === "reps" ? (size === 1 ? "rep" : "reps") : unit;
  return `${change > 0 ? "+" : "−"}${size} ${word}`;
}

type Line = { id: string; title: string; middle: string; right: string; up: boolean };

/**
 * The one place for detail under the weekly charts: the main lifts over the whole period, or in the week
 * that was tapped in the chart. Tap a lift for its own chart.
 */
export function MainLifts({
  data,
  ids,
  from,
  week,
  weekValue,
  onWholePeriod,
}: {
  data: ProgressData;
  ids: readonly string[];
  /** First day of the period, null = everything. */
  from: string | null;
  /** The Monday of the tapped week. */
  week: string | null;
  /** The chart's value of that week. */
  weekValue: string;
  onWholePeriod: () => void;
}) {
  const { unit, workouts, exercises } = data;
  const lines = useMemo((): Line[] => {
    if (week !== null) {
      return liftWeeks(workouts, exercises, ids, week).map(({ id, title, best, change, measure }) => ({
        id,
        title,
        middle: formatSet(best, unit),
        right: change === null ? "–" : changeText(change, measure, unit),
        up: change !== null && change > 1e-9,
      }));
    }
    return liftPeriods(workouts, exercises, ids, from).map(({ id, title, first, last, measure }) => ({
      id,
      title,
      middle: `${amount(first, measure, unit)} → ${amount(last, measure, unit)}${measure === "reps" ? " reps" : ""}`,
      right: first === 0 ? "–" : formatPercent((last / first - 1) * 100),
      up: last > first + 1e-9,
    }));
  }, [workouts, exercises, ids, from, week, unit]);

  const columns = "grid grid-cols-[minmax(0,1fr)_auto_64px] items-center gap-3 px-4";
  return (
    <section aria-label="Your main lifts" className="mx-4 mb-6">
      <h2 className="px-4 pb-2 text-[13px] leading-[18px] text-secondary uppercase">Your main lifts</h2>
      <div className="inset-group overflow-hidden rounded-[10px] bg-group">
        {week !== null ? (
          <div className="flex min-h-[44px] items-center justify-between gap-3 pl-4">
            <p aria-live="polite" className="tnum text-[15px] font-semibold text-label">
              Week of {formatDay(week)}: {weekValue}
            </p>
            <button type="button" onClick={onWholePeriod} className="h-11 shrink-0 px-4 text-[15px] text-accent active:opacity-60">
              Whole period
            </button>
          </div>
        ) : null}
        {lines.length === 0 ? (
          <p className="px-4 py-3 text-[15px] text-secondary">None of your main lifts {week === null ? "in this period" : "this week"}.</p>
        ) : (
          <>
            <div className={`${columns} py-2 text-[13px] leading-[18px] text-secondary`} aria-hidden="true">
              <span>Exercise</span>
              <span>{week === null ? "Start → now" : "Best set"}</span>
              <span className="text-right">{week === null ? "Change" : "vs last wk"}</span>
            </div>
            {lines.map(({ id, title, middle, right, up }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  updateFilters({ type: "exercise", id });
                  window.scrollTo({ top: 0 });
                }}
                className={`${columns} tnum min-h-[44px] w-full py-2 text-left text-[15px] leading-[20px] active:bg-fill`}
              >
                <span className="line-clamp-3 text-label">{title}</span>
                <span className="text-right whitespace-nowrap text-label">{middle}</span>
                <span className={`text-right whitespace-nowrap ${up ? "font-semibold text-label" : "text-secondary"}`}>{right}</span>
              </button>
            ))}
          </>
        )}
      </div>
      <p className="px-4 pt-2 text-[13px] leading-[18px] text-secondary">
        {week === null
          ? "Est. 1RM per lift. Tap a week in the chart to see only that week."
          : "The change is in est. 1RM against the week before. Tap the week again for the whole period."}
      </p>
    </section>
  );
}
