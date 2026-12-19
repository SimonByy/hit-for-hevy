"use client";

import { useMemo, useState } from "react";
import { Sparkline } from "@/components/charts/Chart";
import { growthOf, LiftSheet } from "@/components/screens/LiftStrength";
import { ChangePill } from "@/components/ui/ChangePill";
import { formatDay, formatPercent, formatSet, periodTitle } from "@/lib/progress-format";
import { updateFilters } from "@/lib/progress-store";
import { liftPeriods, liftWeeks, muscleOf, MUSCLE_COLOR, periodStart, type Muscle, type Period } from "@/lib/stats";
import type { ProgressData } from "@/lib/workouts-server";

type Line = { id: string; title: string; detail: string | null; scores: readonly number[]; change: string | null; up: boolean };

/**
 * The one place for detail under the weekly charts: the main lifts over the whole period, or in the week
 * that was tapped in the chart. Tap a lift for its strength in a sheet, without leaving the page.
 */
export function MainLifts({
  data,
  ids,
  period,
  week,
  onWholePeriod,
}: {
  data: ProgressData;
  ids: readonly string[];
  period: Period;
  /** The Monday of the tapped week. */
  week: string | null;
  onWholePeriod: () => void;
}) {
  const { unit, workouts, exercises, today } = data;
  const [open, setOpen] = useState<string | null>(null);
  const lines = useMemo((): Line[] => {
    if (week !== null) {
      return liftWeeks(workouts, exercises, ids, week).map(({ id, title, best, change }) => ({
        id,
        title,
        detail: formatSet(best, unit),
        scores: [],
        change: change === null ? null : formatPercent(change),
        up: change !== null && change > 1e-9,
      }));
    }
    return liftPeriods(workouts, exercises, ids, periodStart(period, today), period === "1W").map(({ id, title, points }) => {
      const growth = growthOf(points, points[points.length - 1] as (typeof points)[number]);
      return {
        id,
        title,
        detail: null,
        scores: points.map((point) => point.score),
        change: points.length < 2 ? null : formatPercent(growth),
        up: growth > 1e-9,
      };
    });
  }, [workouts, exercises, ids, period, today, week, unit]);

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
            aria-haspopup="dialog"
            onClick={() => setOpen(id)}
            className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-fill"
          >
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15px] leading-[19px] font-medium text-label">{title}</span>
              {detail !== null ? <span className="tnum mt-0.5 block text-[13px] leading-[17px] text-secondary">{detail}</span> : null}
            </span>
            {week === null ? <Sparkline values={scores} color={MUSCLE_COLOR[muscleOf(exercises[id]?.muscle ?? "other")]} /> : null}
            {change === null ? <span className="w-12 text-right text-[13px] text-secondary">–</span> : <ChangePill text={change} up={up} />}
          </button>
        ))}
      </div>
      <p className="px-4 pt-2 text-[13px] leading-[18px] text-secondary">
        {week === null
          ? period === "1W"
            ? "Growth in strength against the week before. Tap a lift for its chart."
            : "Growth in strength. Tap a lift for its chart, or a week in the chart above to see only that week."
          : "Best set, and the change in strength against the week before."}
      </p>
      <LiftSheet data={data} id={open} period={period} onClose={() => setOpen(null)} />
    </section>
  );
}

/** How each muscle group grew in strength. Tap one to open it. */
export function MuscleTiles({ changes, period }: { changes: readonly { muscle: Muscle; percent: number }[]; period: Period }) {
  if (changes.length === 0) return null;
  return (
    <section aria-label="Strength per muscle group" className="mx-4 mb-6">
      <div className="px-1 pb-2">
        <h2 className="text-[20px] leading-[25px] font-semibold text-label">Strength per muscle group</h2>
        <p className="text-[13px] leading-[18px] text-secondary">{periodTitle(period)}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {changes.map(({ muscle, percent }) => (
          <button
            key={muscle}
            type="button"
            onClick={() => {
              updateFilters({ type: "metric", metric: "strength" }, { type: "onlyMuscle", muscle });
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
