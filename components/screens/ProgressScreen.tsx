"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Chart } from "@/components/charts/Chart";
import { MainLifts } from "@/components/screens/MainLifts";
import { ActiveFilters, FilterLayers, ProgressSearch } from "@/components/screens/ProgressFilters";
import { ProgressNotice } from "@/components/screens/ProgressNotice";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { Filters } from "@/lib/progress-filters";
import {
  bodyweightSummary,
  exerciseSummary,
  formatDay,
  formatKg,
  formatMetric,
  formatPercent,
  formatSet,
  METRIC_LABEL,
  strengthSummary,
  toUnit,
  weeklySummary,
} from "@/lib/progress-format";
import { updateFilters, useFilters, useProgress } from "@/lib/progress-store";
import {
  bodyweightSeries,
  E1RM_MAX_REPS,
  exerciseCounts,
  exerciseSeries,
  mainLifts,
  metricsFor,
  overallStrength,
  PERIODS,
  periodStart,
  weeklySeries,
  type Metric,
  type Muscle,
  type Period,
} from "@/lib/stats";
import type { ProgressData } from "@/lib/workouts-server";

const PERIOD_OPTIONS = PERIODS.map((period) => ({ value: period, label: period }));
const PERIOD_WORDS: Record<Period, string> = {
  "4W": "in the last 4 weeks",
  "3M": "in the last 3 months",
  "6M": "in the last 6 months",
  "1Y": "in the last year",
  All: "yet",
};
const NO_MUSCLES: readonly Muscle[] = [];
const plainTick = (value: number) => (value >= 1000 ? `${value / 1000}k` : String(value));

type ViewProps = { data: ProgressData; filters: Filters; loading: boolean; metric: Metric };

/** The metrics of this view. An exercise only has those that its sets can say something about. */
function metricsOf(view: Filters["view"], data: ProgressData | null, exerciseId: string | null): readonly Metric[] {
  if (view === "bodyweight") return [];
  if (view === "muscle") return ["volume", "reps"];
  if (view === "overall" || data === null || exerciseId === null) return ["e1rm", "volume", "reps"];
  const sets = data.workouts.flatMap((workout) => workout.exercises.filter((e) => e.id === exerciseId).flatMap((e) => e.sets));
  return metricsFor(data.exercises[exerciseId]?.type ?? "weight_reps", sets);
}

export function ProgressScreen() {
  const { data, importing, error } = useProgress();
  const filters = useFilters();
  const exercises = useMemo(() => (data === null ? [] : exerciseCounts(data.workouts, data.exercises)), [data]);
  // Without a chosen exercise, show the most trained one right away.
  const inside = exercises.filter((item) => filters.muscles.length === 0 || filters.muscles.includes(item.muscle));
  const chosen = exercises.find((item) => item.id === filters.exerciseId) ?? null;
  const exercise = chosen ?? inside[0] ?? null;
  const exerciseId = exercise?.id ?? null;
  const metrics = useMemo(() => metricsOf(filters.view, data, exerciseId), [filters.view, data, exerciseId]);
  const metric = metrics.includes(filters.metric) ? filters.metric : (metrics[0] ?? "reps");
  if (data === null) return <ProgressNotice first importing={importing} error={error} />;
  const view: ViewProps = { data, filters, loading: importing !== null, metric };

  return (
    <>
      <ProgressNotice importing={importing} error={error} />
      <ProgressSearch exercises={exercises} />
      <ActiveFilters filters={filters} exerciseTitle={chosen?.title ?? null} />
      <FilterLayers filters={filters} exercises={exercises} shownExercise={exerciseId} metrics={metrics} metric={metric} />
      {filters.view === "bodyweight" ? (
        <BodyweightView {...view} />
      ) : filters.view === "exercise" && exercise !== null ? (
        <ExerciseView {...view} id={exercise.id} />
      ) : (
        <GroupView key={`${filters.view}-${filters.period}-${filters.muscles.join()}`} {...view} />
      )}
    </>
  );
}

/** Period switch, one-line summary and chart, then anything extra, then (for single days) every value as a list. */
function ChartCard({
  filters,
  summary,
  note,
  empty,
  chart,
  extra,
  values,
}: {
  filters: Filters;
  summary: string;
  note: string;
  empty: ReactNode;
  /** Null = nothing to draw: `empty` says why. */
  chart: ReactNode | null;
  extra?: ReactNode;
  values?: { key: string; label: string; value: string }[];
}) {
  return (
    <div className="-mx-4 pt-2">
      <InsetGroup footer={chart === null ? undefined : note}>
        <div className="px-4 pt-3 pb-2">
          <SegmentedControl
            label="Period"
            options={PERIOD_OPTIONS}
            value={filters.period}
            onChange={(period) => updateFilters({ type: "period", period })}
          />
          {chart === null ? (
            <div className="py-8 text-center text-[17px] leading-[22px] text-secondary">{empty}</div>
          ) : (
            <>
              <h2 className="tnum pt-4 pb-2 text-[17px] leading-[22px] font-semibold text-label">{summary}</h2>
              {chart}
            </>
          )}
        </div>
      </InsetGroup>
      {chart === null ? null : extra}
      {chart === null || values === undefined ? null : (
        <InsetGroup>
          <details className="group">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between px-4 text-[17px] text-label active:bg-fill [&::-webkit-details-marker]:hidden">
              All values
              <span className="text-accent group-open:hidden">Show</span>
              <span className="hidden text-accent group-open:inline">Hide</span>
            </summary>
            <ul className="inset-group border-t-[0.5px] border-separator">
              {values.map(({ key, label, value }) => (
                <li key={key} className="tnum flex min-h-[44px] items-center justify-between gap-3 px-4 py-2 text-[15px]">
                  <span className="text-label">{label}</span>
                  <span className="text-right text-secondary">{value}</span>
                </li>
              ))}
            </ul>
          </details>
        </InsetGroup>
      )}
    </div>
  );
}

/** The box under a chart: the day with its value, and what was behind it. */
function Picked({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <p className="tnum font-semibold text-label">{title}</p>
      <p className="tnum">{children}</p>
    </>
  );
}

function ExerciseView({ data, filters, metric, id }: ViewProps & { id: string }) {
  const info = data.exercises[id];
  const title = info?.title ?? "Exercise";
  const type = info?.type ?? "weight_reps";
  const { unit } = data;
  const points = useMemo(
    () => exerciseSeries(data.workouts, id, type, metric, periodStart(filters.period, data.today)),
    [data, id, type, metric, filters.period],
  );
  const summary = exerciseSummary(title, metric, points, filters.period, unit);
  const prs = points.filter((point) => point.pr).length;
  const about: Record<Metric, string> = {
    e1rm: `Estimated from sets of up to ${E1RM_MAX_REPS} reps.`,
    heaviest: "The heaviest set of the day, without warm-ups.",
    volume: "Weight × reps of the day, without warm-ups.",
    reps: "All reps of the day, without warm-ups.",
  };

  return (
      <ChartCard
        filters={filters}
        summary={summary}
        note={`${about[metric]}${prs === 0 ? "" : prs === 1 ? " The open dot is a PR." : ` The ${prs} open dots are PRs.`}`}
        empty={`No sets for ${title} ${PERIOD_WORDS[filters.period]}.`}
        chart={
          points.length === 0 ? null : (
            <Chart
              key={`${id}-${metric}-${filters.period}`}
              kind="line"
              points={points.map((point) => ({
                date: point.date,
                value: metric === "reps" ? point.value : toUnit(point.value, unit),
                marked: point.pr,
              }))}
              label={summary}
              tick={plainTick}
              hint="Touch the chart to see a day."
              detail={(i) => {
                const point = points[i];
                return point ? (
                  <Picked
                    title={`${formatDay(point.date, true)}: ${formatMetric(metric, point.value, unit)}${point.pr ? " (PR)" : ""}`}
                  >
                    {point.sets.map((set) => formatSet(set, unit)).join(", ")}
                  </Picked>
                ) : null;
              }}
            />
          )
        }
        values={[...points].reverse().map((point) => ({
          key: point.date,
          label: formatDay(point.date, true),
          value: `${formatMetric(metric, point.value, unit)}${point.pr ? " · PR" : ""}`,
        }))}
      />
  );
}

/** Overall strength, or volume and reps per week: for everything, or for the chosen muscle groups. */
function GroupView(props: ViewProps) {
  const { filters, metric } = props;
  /** The Monday of the week tapped in the chart. Stays when only the metric changes. */
  const [week, setWeek] = useState<string | null>(null);
  const muscles = filters.view === "muscle" ? filters.muscles : NO_MUSCLES;
  return metric === "e1rm" ? (
    <StrengthView {...props} week={week} setWeek={setWeek} />
  ) : (
    <WeeklyView {...props} metric={metric === "reps" ? "reps" : "volume"} muscles={muscles} week={week} setWeek={setWeek} />
  );
}

type WeekPick = { week: string | null; setWeek: (week: string | null) => void };

/** The chosen week as a point of this chart, and the tap that changes it. */
function pickWeek(points: readonly { date: string }[], { week, setWeek }: WeekPick) {
  const index = week === null ? -1 : points.findIndex((point) => point.date === week);
  return {
    picked: index < 0 ? null : index,
    onPick: (next: number | null) => setWeek(next === null ? null : (points[next]?.date ?? null)),
  };
}

function StrengthView({ data, filters, loading, week, setWeek }: ViewProps & WeekPick) {
  const from = periodStart(filters.period, data.today);
  const { points, lifts } = useMemo(() => overallStrength(data.workouts, data.exercises, from), [data, from]);
  const summary = strengthSummary(points, filters.period);
  const pick = pickWeek(points, { week, setWeek });
  const point = pick.picked === null ? undefined : points[pick.picked];
  return (
    <ChartCard
      filters={filters}
      summary={summary}
      note={`Average change in est. 1RM of your ${lifts.length} most trained lifts, per week.`}
      empty={loading ? "Your workouts are still loading." : `Not enough sets with weights ${PERIOD_WORDS[filters.period]}.`}
      chart={
        points.length < 2 ? null : (
          <Chart kind="line" points={points} label={summary} tick={formatPercent} {...pick} />
        )
      }
      extra={
        <MainLifts
          data={data}
          ids={lifts}
          from={from}
          week={point?.date ?? null}
          weekValue={point ? formatPercent(point.value) : ""}
          onWholePeriod={() => setWeek(null)}
        />
      }
    />
  );
}

function WeeklyView({
  data,
  filters,
  loading,
  metric,
  muscles,
  week,
  setWeek,
}: Omit<ViewProps, "metric"> & WeekPick & { metric: "volume" | "reps"; muscles: readonly Muscle[] }) {
  const { unit } = data;
  const from = periodStart(filters.period, data.today);
  const points = useMemo(
    () => weeklySeries(data.workouts, data.exercises, muscles, metric, from, data.today),
    [data, muscles, metric, from],
  );
  const lifts = useMemo(() => mainLifts(data.workouts, data.exercises, muscles, from), [data, muscles, from]);
  const name = muscles.length === 0 ? "Total" : muscles.join(" + ");
  const summary = weeklySummary(name, metric, points, filters.period, unit);
  const shown = (value: number) => (metric === "reps" ? value : toUnit(value, unit));
  const pick = pickWeek(points, { week, setWeek });
  const point = pick.picked === null ? undefined : points[pick.picked];
  return (
    <ChartCard
      filters={filters}
      summary={summary}
      note={`${METRIC_LABEL[metric]} per week, without warm-ups. Each exercise counts for its main muscle group. The line is the 4-week average, the light bar is this week so far.`}
      empty={
        loading
          ? "Your workouts are still loading."
          : `No sets ${muscles.length === 0 ? "with weight or reps" : `for ${name}`} ${PERIOD_WORDS[filters.period]}.`
      }
      chart={
        points.length === 0 ? null : (
          <Chart
            kind="bar"
            points={points.map((item) => ({
              date: item.date,
              value: shown(item.value),
              line: item.trend === null ? null : shown(item.trend),
              faded: item.partial,
            }))}
            label={summary}
            tick={plainTick}
            {...pick}
          />
        )
      }
      extra={
        <MainLifts
          data={data}
          ids={lifts}
          from={from}
          week={point?.date ?? null}
          weekValue={point ? formatMetric(metric, point.value, unit) : ""}
          onWholePeriod={() => setWeek(null)}
        />
      }
    />
  );
}

function BodyweightView({ data, filters }: ViewProps) {
  const { unit } = data;
  const points = useMemo(
    () => bodyweightSeries(data.bodyweight, periodStart(filters.period, data.today)),
    [data, filters.period],
  );
  const summary = bodyweightSummary(points, filters.period, unit);
  return (
    <ChartCard
      filters={filters}
      summary={summary}
      note="The line is the 7-day average, so daily swings disappear. The dots are what you logged."
      empty={
        <>
          No bodyweight logged {PERIOD_WORDS[filters.period]}.
          <Link href="/goals" className="flex min-h-[44px] items-center justify-center text-accent active:opacity-60">
            Log it in Goals
          </Link>
        </>
      }
      chart={
        points.length === 0 ? null : (
          <Chart
            key={filters.period}
            kind="line"
            smooth
            points={points.map((point) => ({
              date: point.date,
              value: toUnit(point.value, unit),
              line: toUnit(point.average, unit),
            }))}
            label={summary}
            tick={plainTick}
            hint="Touch the chart to see a day."
            detail={(i) => {
              const point = points[i];
              return point ? (
                <Picked title={`${formatDay(point.date, true)}: ${formatKg(point.value, unit)} ${unit}`}>
                  7-day average {formatKg(point.average, unit)} {unit}
                </Picked>
              ) : null;
            }}
          />
        )
      }
      values={[...points].reverse().map((point) => ({
        key: point.date,
        label: formatDay(point.date, true),
        value: `${formatKg(point.value, unit)} ${unit}`,
      }))}
    />
  );
}
