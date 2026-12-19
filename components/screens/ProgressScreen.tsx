"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Chart } from "@/components/charts/Chart";
import { MainLifts, MuscleTiles } from "@/components/screens/MainLifts";
import { FilterLayers, ProgressSearch } from "@/components/screens/ProgressFilters";
import { ProgressNotice } from "@/components/screens/ProgressNotice";
import { ChangePill } from "@/components/ui/ChangePill";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { Filters } from "@/lib/progress-filters";
import {
  bodyweightSummary,
  compact,
  exerciseSummary,
  formatDay,
  formatKg,
  formatMetric,
  formatPercent,
  formatSet,
  METRIC_LABEL,
  periodText,
  strengthSummary,
  toUnit,
  weeklySummary,
} from "@/lib/progress-format";
import { updateFilters, useFilters, useProgress } from "@/lib/progress-store";
import {
  bodyweightSeries,
  compareWeeks,
  E1RM_MAX_REPS,
  exerciseCounts,
  exerciseSeries,
  mainLifts,
  metricsFor,
  MUSCLE_COLOR,
  MUSCLES,
  muscleOf,
  overallStrength,
  PERIODS,
  periodStart,
  periodTotals,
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

type ViewProps = { data: ProgressData; filters: Filters; loading: boolean; metrics: readonly Metric[]; metric: Metric };

/** The metrics of this view. An exercise only has those that its sets can say something about. */
function metricsOf(view: Filters["view"], data: ProgressData | null, exerciseId: string | null): readonly Metric[] {
  if (view === "bodyweight") return [];
  if (view !== "exercise" || data === null || exerciseId === null) return ["e1rm", "volume", "reps"];
  const sets = data.workouts.flatMap((workout) => workout.exercises.filter((e) => e.id === exerciseId).flatMap((e) => e.sets));
  return metricsFor(data.exercises[exerciseId]?.type ?? "weight_reps", sets);
}

export function ProgressScreen() {
  const { data, importing, error } = useProgress();
  const filters = useFilters();
  const exercises = useMemo(() => (data === null ? [] : exerciseCounts(data.workouts, data.exercises)), [data]);
  // Without a chosen exercise, show the most trained one right away.
  const inside = exercises.filter((item) => filters.muscles.length === 0 || filters.muscles.includes(item.muscle));
  const exercise = exercises.find((item) => item.id === filters.exerciseId) ?? inside[0] ?? null;
  const exerciseId = exercise?.id ?? null;
  const metrics = useMemo(() => metricsOf(filters.view, data, exerciseId), [filters.view, data, exerciseId]);
  const metric = metrics.includes(filters.metric) ? filters.metric : (metrics[0] ?? "reps");
  if (data === null) return <ProgressNotice first importing={importing} error={error} />;
  const view: ViewProps = { data, filters, loading: importing !== null, metrics, metric };

  return (
    <>
      <ProgressNotice importing={importing} error={error} />
      <ProgressSearch exercises={exercises} />
      <FilterLayers filters={filters} exercises={exercises} shownExercise={exerciseId} />
      {filters.view === "bodyweight" ? (
        <BodyweightView key={filters.period} {...view} />
      ) : filters.view === "exercise" && exerciseId !== null ? (
        <ExerciseView key={`${exerciseId}-${metric}-${filters.period}`} {...view} id={exerciseId} />
      ) : (
        <GroupView key={`${filters.view}-${filters.period}-${filters.muscles.join()}`} {...view} />
      )}
    </>
  );
}

type Headline = {
  label: string;
  value: string;
  /** Next to the number: the change, or PR. */
  pill?: { text: string; up: boolean } | null;
  sub: string;
};

/** The card everything is about: metric, one big number, the chart and the period. Then three tiles. */
function Hero({
  view: { filters, metrics, metric },
  headline,
  note,
  empty,
  chart,
  tiles,
  extra,
  values,
}: {
  view: ViewProps;
  headline: Headline;
  note: string;
  empty: ReactNode;
  /** Null = nothing to draw: `empty` says why. */
  chart: ReactNode | null;
  tiles: readonly { value: string; label: string }[];
  extra?: ReactNode;
  values?: { key: string; label: string; value: string }[];
}) {
  const names: Record<Metric, string> = { ...METRIC_LABEL, heaviest: "Heaviest", ...(filters.view === "exercise" ? {} : { e1rm: "Strength" }) };
  return (
    <div className="-mx-4 pt-2">
      <section className="mx-4 rounded-[18px] bg-group px-4 pt-4 pb-4">
        {metrics.length > 1 ? (
          <div className="pb-4">
            <SegmentedControl
              label="Metric"
              options={metrics.map((value) => ({ value, label: names[value] }))}
              value={metric}
              onChange={(next) => updateFilters({ type: "metric", metric: next })}
            />
          </div>
        ) : null}
        {chart === null ? (
          <div className="px-2 pt-6 pb-10 text-center text-[17px] leading-[22px] text-secondary">{empty}</div>
        ) : (
          <>
            <div aria-live="polite">
              <h2 className="text-[15px] leading-[20px] font-medium text-secondary">{headline.label}</h2>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="tnum text-[40px] leading-[48px] font-bold tracking-[-0.5px] text-label">{headline.value}</span>
                {headline.pill ? <ChangePill {...headline.pill} /> : null}
              </p>
              <p className="tnum min-h-[40px] text-[15px] leading-[20px] text-secondary">{headline.sub}</p>
            </div>
            {chart}
          </>
        )}
        <div className="pt-3">
          <SegmentedControl
            label="Period"
            options={PERIOD_OPTIONS}
            value={filters.period}
            onChange={(period) => updateFilters({ type: "period", period })}
          />
        </div>
      </section>
      {chart === null ? null : (
        <>
          <dl className="mx-4 mt-2 grid grid-cols-3 gap-2">
            {tiles.map(({ value, label }) => (
              <div key={label} className="flex flex-col-reverse justify-end rounded-[14px] bg-group px-3 py-3">
                <dt className="text-[13px] leading-[17px] text-secondary">{label}</dt>
                <dd className="tnum text-[22px] leading-[27px] font-bold text-label">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="px-8 pt-2 pb-4 text-[13px] leading-[18px] text-secondary">{note}</p>
          {extra}
        </>
      )}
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

/** The change between two values as a label, or nothing when it can't be said. */
const changeOf = (from: number, to: number) =>
  from <= 0 ? null : { text: formatPercent((to / from - 1) * 100), up: to > from + 1e-9 };

function ExerciseView({ id, ...view }: ViewProps & { id: string }) {
  const { data, filters, metric } = view;
  const [picked, setPicked] = useState<number | null>(null);
  const { unit } = data;
  const info = data.exercises[id];
  const title = info?.title ?? "Exercise";
  const type = info?.type ?? "weight_reps";
  const points = useMemo(
    () => exerciseSeries(data.workouts, id, type, metric, periodStart(filters.period, data.today)),
    [data, id, type, metric, filters.period],
  );
  const first = points[0];
  const last = points[points.length - 1];
  const point = picked === null ? undefined : points[picked];
  const prs = points.filter((item) => item.pr).length;
  const show = (value: number) => formatMetric(metric, value, unit);
  const about: Record<Metric, string> = {
    e1rm: `Estimated from sets of up to ${E1RM_MAX_REPS} reps.`,
    heaviest: "The heaviest set of the day, without warm-ups.",
    volume: "Weight × reps of the day, without warm-ups.",
    reps: "All reps of the day, without warm-ups.",
  };
  const headline: Headline = point
    ? {
        label: formatDay(point.date, true),
        value: show(point.value),
        pill: point.pr ? { text: "PR", up: true } : null,
        sub: point.sets.map((set) => formatSet(set, unit)).join(", "),
      }
    : {
        label: title,
        value: show(last?.value ?? 0),
        pill: first && points.length > 1 ? changeOf(first.value, last?.value ?? 0) : null,
        sub: points.length > 1 && first ? `From ${show(first.value)} ${periodText(filters.period, first.date)}` : "One workout so far",
      };

  return (
    <Hero
      view={view}
      headline={headline}
      note={`Tap or drag over the chart to see a day. ${about[metric]}${prs === 0 ? "" : " Open dots are PRs."}`}
      empty={`No sets for ${title} ${PERIOD_WORDS[filters.period]}.`}
      chart={
        points.length === 0 ? null : (
          <Chart
            kind="line"
            scrub
            color={MUSCLE_COLOR[muscleOf(info?.muscle ?? "other")]}
            points={points.map((item) => ({
              date: item.date,
              value: metric === "reps" ? item.value : toUnit(item.value, unit),
              marked: item.pr,
            }))}
            label={exerciseSummary(title, metric, points, filters.period, unit)}
            tick={plainTick}
            picked={picked}
            onPick={setPicked}
          />
        )
      }
      tiles={[
        { value: metric === "reps" || metric === "volume" ? compact(bestOf(points, metric === "volume" ? unit : null)) : formatKg(bestOf(points, null), unit), label: metric === "reps" ? "best day, reps" : metric === "volume" ? `best day, ${unit}` : `best, ${unit}` },
        { value: String(points.length), label: points.length === 1 ? "workout" : "workouts" },
        metric === "e1rm" || metric === "heaviest"
          ? { value: String(prs), label: prs === 1 ? "PR" : "PRs" }
          : { value: compact(averageOf(points, metric === "volume" ? unit : null)), label: "average" },
      ]}
      values={[...points].reverse().map((item) => ({
        key: item.date,
        label: formatDay(item.date, true),
        value: `${show(item.value)}${item.pr ? " · PR" : ""}`,
      }))}
    />
  );
}

/** Highest value; volumes are turned into the user's unit first. */
function bestOf(points: readonly { value: number }[], unit: ProgressData["unit"] | null): number {
  const best = Math.max(0, ...points.map((point) => point.value));
  return unit === null ? best : toUnit(best, unit);
}

function averageOf(points: readonly { value: number }[], unit: ProgressData["unit"] | null): number {
  const mean = points.reduce((sum, point) => sum + point.value, 0) / Math.max(1, points.length);
  return unit === null ? mean : toUnit(mean, unit);
}

/** Strength, volume and reps per week: for everything, or for the chosen muscle groups. */
function GroupView(view: ViewProps) {
  const { data, filters, loading, metric } = view;
  const { unit } = data;
  /** The Monday of the week tapped in the chart. Stays when only the metric changes. */
  const [week, setWeek] = useState<string | null>(null);
  const muscles = filters.view === "muscle" ? filters.muscles : NO_MUSCLES;
  const from = periodStart(filters.period, data.today);
  const strength = useMemo(() => overallStrength(data.workouts, data.exercises, from, muscles), [data, from, muscles]);
  const weekly = useMemo(
    () => (metric === "e1rm" ? [] : weeklySeries(data.workouts, data.exercises, muscles, metric === "reps" ? "reps" : "volume", from, data.today)),
    [data, muscles, metric, from],
  );
  const lifts = useMemo(
    () => (metric === "e1rm" ? strength.lifts : mainLifts(data.workouts, data.exercises, muscles, from)),
    [metric, strength, data, muscles, from],
  );
  const totals = useMemo(() => periodTotals(data.workouts, data.exercises, muscles, from, data.today), [data, muscles, from]);
  const groups = useMemo(
    () =>
      muscles.length > 0
        ? []
        : MUSCLES.filter((muscle) => muscle !== "Other").flatMap((muscle) => {
            const { points } = overallStrength(data.workouts, data.exercises, from, [muscle]);
            const last = points[points.length - 1];
            return last === undefined || points.length < 2 ? [] : [{ muscle, percent: last.value }];
          }),
    [data, muscles, from],
  );

  const name = muscles.length === 0 ? null : muscles.join(" + ");
  const color = muscles.length === 1 ? MUSCLE_COLOR[muscles[0] as Muscle] : undefined;
  const points = metric === "e1rm" ? strength.points : weekly;
  const index = week === null ? -1 : points.findIndex((point) => point.date === week);
  const point = points[index];
  const pick = {
    picked: index < 0 ? null : index,
    onPick: (next: number | null) => setWeek(next === null ? null : (points[next]?.date ?? null)),
  };
  const firstDay = points[0]?.date ?? data.today;
  const unitMetric = metric === "reps" ? "reps" : "volume";
  const shown = (value: number) => (metric === "reps" ? value : toUnit(value, unit));

  let headline: Headline;
  let summary: string;
  if (metric === "e1rm") {
    const value = (point ?? points[points.length - 1])?.value ?? 0;
    const count = strength.lifts.length;
    summary = strengthSummary(strength.points, filters.period, name ?? "Overall");
    headline = {
      label: point ? `Week of ${formatDay(point.date, true)}` : `${name ?? "Overall"} strength`,
      value: formatPercent(value),
      sub: point
        ? "Since the start of this period"
        : `${count === 1 ? "Growth of your main lift" : `Average growth of your ${count} main lifts`} ${periodText(filters.period, firstDay)}`,
    };
  } else {
    const compared = compareWeeks(weekly);
    summary = weeklySummary(name ?? "Total", unitMetric, weekly, filters.period, unit);
    headline = {
      label: point ? `Week of ${formatDay(point.date, true)}` : `${name ?? "Total"} ${unitMetric}${compared === null ? "" : " per week"}`,
      value: formatMetric(unitMetric, point?.value ?? compared?.to ?? weekly[weekly.length - 1]?.value ?? 0, unit),
      pill: point || compared === null ? null : changeOf(compared.from, compared.to),
      sub: point
        ? `${METRIC_LABEL[metric]} of this week`
        : compared === null
          ? "This week so far"
          : `Recent average, from ${formatMetric(unitMetric, compared.from, unit)} ${periodText(filters.period, firstDay)}`,
    };
  }

  return (
    <Hero
      view={view}
      headline={headline}
      note={
        metric === "e1rm"
          ? "Strength is your est. 1RM. Each exercise counts for its main muscle group."
          : "Without warm-ups. The line is the 4-week average, the light bar is this week so far."
      }
      empty={
        loading
          ? "Your workouts are still loading."
          : metric === "e1rm"
            ? `Not enough ${name === null ? "" : `${name} `}sets with weight to show strength ${PERIOD_WORDS[filters.period]}.`
            : `No sets ${name === null ? "with weight or reps" : `for ${name}`} ${PERIOD_WORDS[filters.period]}.`
      }
      chart={
        points.length < (metric === "e1rm" ? 2 : 1) ? null : metric === "e1rm" ? (
          <Chart kind="line" points={strength.points} label={summary} tick={formatPercent} color={color} {...pick} />
        ) : (
          <Chart
            kind="bar"
            points={weekly.map((item) => ({
              date: item.date,
              value: shown(item.value),
              line: item.trend === null ? null : shown(item.trend),
              faded: item.partial,
            }))}
            label={summary}
            tick={plainTick}
            color={color}
            {...pick}
          />
        )
      }
      tiles={[
        { value: String(totals.workouts), label: totals.workouts === 1 ? "workout" : "workouts" },
        { value: String(totals.prs), label: totals.prs === 1 ? "PR" : "PRs" },
        { value: compact(toUnit(totals.weeklyVolume, unit)), label: `${unit} a week` },
      ]}
      extra={
        <>
          <MainLifts data={data} ids={lifts} from={from} week={point?.date ?? null} onWholePeriod={() => setWeek(null)} />
          <MuscleTiles changes={groups} />
        </>
      }
    />
  );
}

function BodyweightView(view: ViewProps) {
  const { data, filters } = view;
  const { unit } = data;
  const [picked, setPicked] = useState<number | null>(null);
  const points = useMemo(
    () => bodyweightSeries(data.bodyweight, periodStart(filters.period, data.today)),
    [data, filters.period],
  );
  const show = (kg: number) => `${formatKg(kg, unit)} ${unit}`;
  const first = points[0];
  const last = points[points.length - 1];
  const point = picked === null ? undefined : points[picked];
  const weights = points.map((item) => item.value);
  const change = first && last ? Math.round(toUnit(last.average - first.average, unit) * 10) / 10 : 0;
  return (
    <Hero
      view={view}
      headline={
        point
          ? { label: formatDay(point.date, true), value: show(point.value), sub: `7-day average ${show(point.average)}` }
          : {
              label: "Bodyweight, 7-day average",
              value: show(last?.average ?? 0),
              pill: points.length < 2 ? null : { text: change === 0 ? "Same" : `${change > 0 ? "+" : "−"}${Math.abs(change)} ${unit}`, up: false },
              sub: first && points.length > 1 ? `From ${show(first.average)} ${periodText(filters.period, first.date)}` : "Logged once so far",
            }
      }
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
            kind="line"
            smooth
            scrub
            points={points.map((item) => ({ date: item.date, value: toUnit(item.value, unit), line: toUnit(item.average, unit) }))}
            label={bodyweightSummary(points, filters.period, unit)}
            tick={plainTick}
            picked={picked}
            onPick={setPicked}
          />
        )
      }
      tiles={[
        { value: formatKg(Math.min(...weights), unit), label: `lowest, ${unit}` },
        { value: formatKg(Math.max(...weights), unit), label: `highest, ${unit}` },
        { value: String(points.length), label: points.length === 1 ? "weigh-in" : "weigh-ins" },
      ]}
      values={[...points].reverse().map((item) => ({ key: item.date, label: formatDay(item.date, true), value: show(item.value) }))}
    />
  );
}
