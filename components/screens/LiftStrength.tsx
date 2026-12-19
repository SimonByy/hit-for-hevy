"use client";

import { useMemo, useState } from "react";
import { Chart } from "@/components/charts/Chart";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ChangePill } from "@/components/ui/ChangePill";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatDay, formatPercent, formatSet, periodText } from "@/lib/progress-format";
import { updateFilters } from "@/lib/progress-store";
import { liftPoints, MUSCLE_COLOR, muscleOf, PERIODS, periodStart, type LiftPoint, type Period } from "@/lib/stats";
import type { WeightUnit } from "@/lib/units";
import type { ProgressData } from "@/lib/workouts-server";

export const PERIOD_OPTIONS = PERIODS.map((period) => ({ value: period, label: period }));

export type Headline = {
  label: string;
  value: string;
  /** Next to the number: the change, or PR. */
  pill?: { text: string; up: boolean } | null;
  sub: string;
};

/** One big number with a line above and below it. */
export function HeadlineView({ headline }: { headline: Headline }) {
  return (
    <div aria-live="polite">
      <p className="text-[15px] leading-[20px] font-medium text-secondary">{headline.label}</p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="tnum text-[40px] leading-[48px] font-bold tracking-[-0.5px] text-label">{headline.value}</span>
        {headline.pill ? <ChangePill {...headline.pill} /> : null}
      </p>
      <p className="tnum min-h-[40px] text-[15px] leading-[20px] text-secondary">{headline.sub}</p>
    </div>
  );
}

/** Growth of a point since the first one, in %. */
export const growthOf = (points: readonly LiftPoint[], point: LiftPoint) => (point.score / (points[0]?.score ?? point.score) - 1) * 100;

/** The strength of one lift in words: growth in %, with the set behind it. */
export function strengthHeadline(points: readonly LiftPoint[], picked: number | null, period: Period, unit: WeightUnit, name: string): Headline {
  const point = picked === null ? undefined : points[picked];
  const last = points[points.length - 1];
  if (point) {
    return {
      label: period === "1W" ? formatDay(point.date, true) : `Week of ${formatDay(point.date, true)}`,
      value: formatPercent(growthOf(points, point)),
      sub: `Best set ${formatSet(point.set, unit)}`,
    };
  }
  if (!last) return { label: name, value: "", sub: "" };
  // One week says nothing about growth yet, so it shows the set itself.
  if (points.length === 1) return { label: name, value: formatSet(last.set, unit), sub: period === "1W" ? "Best set. Nothing before it to compare with yet." : "Best set. Growth shows after another week." };
  return {
    label: name,
    value: formatPercent(growthOf(points, last)),
    sub: `${periodText(period, (points[0] as LiftPoint).date)}, now ${formatSet(last.set, unit)}`.replace(/^./, (c) => c.toUpperCase()),
  };
}

/** A lift from the list, in a short sheet over the page: its strength and the period. */
export function LiftSheet({ data, id, period: start, onClose }: { data: ProgressData; id: string | null; period: Period; onClose: () => void }) {
  return (
    <BottomSheet open={id !== null} onClose={onClose} title={id === null ? "" : (data.exercises[id]?.title ?? "Exercise")}>
      {id === null ? null : <LiftSheetBody key={id} data={data} id={id} start={start} onClose={onClose} />}
    </BottomSheet>
  );
}

function LiftSheetBody({ data, id, start, onClose }: { data: ProgressData; id: string; start: Period; onClose: () => void }) {
  // Its own period, so looking around here leaves the page as it was.
  const [period, setPeriod] = useState<Period>(start);
  const [picked, setPicked] = useState<number | null>(null);
  const points = useMemo(
    () => liftPoints(data.workouts, data.exercises, id, periodStart(period, data.today), period === "1W"),
    [data, id, period],
  );
  const headline = strengthHeadline(points, picked, period, data.unit, "Strength");
  return (
    <div className="px-4">
      {points.length === 0 ? (
        <p className="py-10 text-center text-[17px] leading-[22px] text-secondary">No sets in this period.</p>
      ) : (
        <>
          <HeadlineView headline={headline} />
          <Chart
            kind="line"
            scrub
            color={MUSCLE_COLOR[muscleOf(data.exercises[id]?.muscle ?? "other")]}
            points={points.map((point) => ({ date: point.date, value: growthOf(points, point) }))}
            label={`Strength ${headline.value} ${headline.sub}`}
            tick={formatPercent}
            picked={picked}
            onPick={setPicked}
          />
        </>
      )}
      <div className="pt-3">
        <SegmentedControl
          label="Period of this lift"
          options={PERIOD_OPTIONS}
          value={period}
          onChange={(next) => {
            setPeriod(next);
            setPicked(null);
          }}
        />
      </div>
      <button
        type="button"
        onClick={() => {
          onClose();
          updateFilters({ type: "metric", metric: "strength" }, { type: "exercise", id }, { type: "period", period });
          window.scrollTo({ top: 0 });
        }}
        className="mx-auto mt-2 flex h-11 items-center px-4 text-[15px] text-accent active:opacity-60"
      >
        Show everything about this lift
      </button>
    </div>
  );
}
