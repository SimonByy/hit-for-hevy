"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Chart } from "@/components/charts/Chart";
import { HeadlineView, growthOf, strengthHeadline, type Headline } from "@/components/screens/LiftStrength";
import { MainLifts, MuscleTiles } from "@/components/screens/MainLifts";
import { FilterLayers, PeriodBar, ProgressSearch, ViewTabs } from "@/components/screens/ProgressFilters";
import { ProgressNotice } from "@/components/screens/ProgressNotice";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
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
  dailySeries,
  E1RM_MAX_REPS,
  exerciseCounts,
  exerciseSeries,
  liftPoints,
  mainLifts,
  hasOneRepMax,
  metricsFor,
  MUSCLE_COLOR,
  MUSCLES,
  muscleOf,
  overallStrength,
  periodStart,
  periodTotals,
  weeklySeries,
  type Metric,
  type Muscle,
  type Period,
} from "@/lib/stats";
import type { ProgressData } from "@/lib/workouts-server";

const PERIOD_WORDS: Record<Period, string> = {
  "1W": "in the last week",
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
  if (view !== "exercise" || data === null || exerciseId === null) return ["strength", "volume", "reps"];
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
      <div className="-mx-4 -mb-2">
        <InsetGroup>
          <Row label="Your week" href="/progress/week" chevron />
        </InsetGroup>
      </div>
      <ProgressSearch exercises={exercises} />
      <ViewTabs view={filters.view} />
      <PeriodBar period={filters.period} />
      <FilterLayers filters={filters} exercises={exercises} shownExercise={exerciseId} />
      {filters.view === "bodyweight" ? (
        <BodyweightView key={filters.period} {...view} />
      ) : filters.view === "exercise" && exerciseId !== null && metric === "strength" ? (
        <ExerciseStrength key={`${exerciseId}-${filters.period}`} {...view} id={exerciseId} />
      ) : filters.view === "exercise" && exerciseId !== null ? (
        <ExerciseView key={`${exerciseId}-${metric}-${filters.period}`} {...view} id={exerciseId} />
      ) : (
        <GroupView key={`${filters.view}-${filters.period}-${filters.muscles.join()}`} {...view} />
      )}
    </>
  );
}

/** The card everything is about: metric, one big number and the chart. Then three tiles. */
function Hero({
  view: { metrics, metric },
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
  const names: Record<Metric, string> = { ...METRIC_LABEL, heaviest: "Heaviest", e1rm: "1RM" };
  return (
    <div className="-mx-4 pt-1">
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
            <HeadlineView headline={headline} />
            {chart}
          </>
        )}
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

/** One exercise as growth in %: the first thing to see of every lift. */
function ExerciseStrength({ id, ...view }: ViewProps & { id: string }) {
  const { data, filters } = view;
  const { unit } = data;
  const [picked, setPicked] = useState<number | null>(null);
  const title = data.exercises[id]?.title ?? "Exercise";
  const type = data.exercises[id]?.type ?? "weight_reps";
  const from = periodStart(filters.period, data.today);
  const daily = filters.period === "1W";
  const points = useMemo(() => liftPoints(data.workouts, data.exercises, id, from, daily), [data, id, from, daily]);
  const days = useMemo(() => exerciseSeries(data.workouts, id, type, "reps", from), [data, id, type, from]);
  const prs = useMemo(
    () => exerciseSeries(data.workouts, id, type, hasOneRepMax(type) ? "e1rm" : "heaviest", from).filter((point) => point.pr).length,
    [data, id, type, from],
  );
  const sets = days.flatMap((day) => day.sets).filter((set) => (set[2] ?? 0) > 0);
  const heaviest = type.includes("assisted") ? 0 : Math.max(0, ...sets.map((set) => set[1] ?? 0));
  const mostReps = Math.max(0, ...sets.map((set) => set[2] ?? 0));
  const headline = strengthHeadline(points, picked, filters.period, unit, title);
  return (
    <Hero
      view={view}
      headline={headline}
      note={`Growth of your best set${daily ? " against the week before" : " per week"}: more weight or more reps both count. Tap or drag over the chart to see ${daily ? "a day" : "a week"}.`}
      empty={`No sets for ${title} ${PERIOD_WORDS[filters.period]}.`}
      chart={
        points.length === 0 ? null : (
          <Chart
            kind="line"
            scrub
            color={MUSCLE_COLOR[muscleOf(data.exercises[id]?.muscle ?? "other")]}
            points={points.map((point) => ({ date: point.date, value: growthOf(points, point) }))}
            label={`${title} strength ${headline.value} ${headline.sub}`}
            tick={formatPercent}
            picked={picked}
            onPick={setPicked}
          />
        )
      }
      tiles={[
        heaviest > 0 ? { value: formatKg(heaviest, unit), label: `top weight, ${unit}` } : { value: String(mostReps), label: "most reps" },
        { value: String(days.length), label: days.length === 1 ? "workout" : "workouts" },
        { value: String(prs), label: prs === 1 ? "PR" : "PRs" },
      ]}
      values={[...points].reverse().map((point, i) => ({
        key: `${point.date}-${i}`,
        label: daily ? formatDay(point.date, true) : `Week of ${formatDay(point.date, true)}`,
        value: `${formatSet(point.set, unit)} · ${formatPercent(growthOf(points, point))}`,
      }))}
    />
  );
}

function ExerciseView({ id, ...view }: ViewProps & { id: string }) {
  const { data, filters } = view;
  // Strength has its own view above.
  const metric = view.metric === "strength" ? "reps" : view.metric;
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
  const about: Record<typeof metric, string> = {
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
        sub: points.length > 1 && first ? `From ${show(first.value)} ${periodText(filters.period, first.date)}` : "One workout in this period",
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
  const daily = filters.period === "1W";
  const strength = useMemo(() => overallStrength(data.workouts, data.exercises, from, muscles, daily), [data, from, muscles, daily]);
  const week7 = useMemo(() => dailySeries(data.workouts, data.exercises, muscles, metric === "reps" ? "reps" : "volume", data.today), [data, muscles, metric]);
  const weekly = useMemo(
    () => (metric === "strength" ? [] : weeklySeries(data.workouts, data.exercises, muscles, metric === "reps" ? "reps" : "volume", from, data.today)),
    [data, muscles, metric, from],
  );
  const lifts = useMemo(
    () => (metric === "strength" ? strength.lifts : mainLifts(data.workouts, data.exercises, muscles, from, daily)),
    [metric, strength, data, muscles, from, daily],
  );
  const totals = useMemo(() => periodTotals(data.workouts, data.exercises, muscles, from, data.today), [data, muscles, from]);
  const volume7 = useMemo(
    () => dailySeries(data.workouts, data.exercises, muscles, "volume", data.today).points.reduce((sum, item) => sum + item.value, 0),
    [data, muscles],
  );
  const groups = useMemo(
    () =>
      muscles.length > 0
        ? []
        : MUSCLES.filter((muscle) => muscle !== "Other").flatMap((muscle) => {
            const { points } = overallStrength(data.workouts, data.exercises, from, [muscle], daily);
            const last = points[points.length - 1];
            return last === undefined || points.length < 2 ? [] : [{ muscle, percent: last.value }];
          }),
    [data, muscles, from, daily],
  );

  const name = muscles.length === 0 ? null : muscles.join(" + ");
  const color = muscles.length === 1 ? MUSCLE_COLOR[muscles[0] as Muscle] : undefined;
  const total7 = week7.points.reduce((sum, item) => sum + item.value, 0);
  const points: readonly { date: string; value: number }[] =
    metric === "strength" ? strength.points : daily ? (total7 > 0 ? week7.points : []) : weekly;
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
  const pointLabel = point ? (daily ? formatDay(point.date, true) : `Week of ${formatDay(point.date, true)}`) : "";
  if (metric === "strength") {
    const value = (point ?? points[points.length - 1])?.value ?? 0;
    const count = strength.lifts.length;
    summary = strengthSummary(strength.points, filters.period, name ?? "Overall");
    headline = {
      label: point ? pointLabel : `${name ?? "Overall"} strength`,
      value: formatPercent(value),
      sub: point
        ? daily
          ? "Against the week before"
          : "Since the start of this period"
        : `${count === 1 ? "Growth of your main lift" : `Average growth of your ${count} main lifts`} ${periodText(filters.period, firstDay)}`,
    };
  } else if (daily) {
    summary = `${name ?? "Total"} ${unitMetric} in the last 7 days: ${formatMetric(unitMetric, total7, unit)}`;
    headline = {
      label: point ? pointLabel : `${name ?? "Total"} ${unitMetric} in 7 days`,
      value: formatMetric(unitMetric, point?.value ?? total7, unit),
      pill: point ? null : changeOf(week7.before, total7),
      sub: point ? `${METRIC_LABEL[metric]} of this day` : `From ${formatMetric(unitMetric, week7.before, unit)} in the 7 days before`,
    };
  } else {
    const compared = compareWeeks(weekly);
    summary = weeklySummary(name ?? "Total", unitMetric, weekly, filters.period, unit);
    headline = {
      label: point ? pointLabel : `${name ?? "Total"} ${unitMetric}${compared === null ? "" : " per week"}`,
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
        metric === "strength"
          ? `Strength grows with more weight or more reps on your best set${daily ? ", here against the week before" : ""}. Each exercise counts for its main muscle group.`
          : daily
            ? "Without warm-ups. Tap a bar to see that day."
            : "Without warm-ups. The line is the 4-week average, the light bar is this week so far."
      }
      empty={
        loading
          ? "Your workouts are still loading."
          : metric === "strength" && daily
            ? `No ${name === null ? "" : `${name} `}lifts of the last week to compare with the week before.`
            : metric === "strength"
            ? `Not enough ${name === null ? "" : `${name} `}sets with weight to show strength ${PERIOD_WORDS[filters.period]}.`
            : `No sets ${name === null ? "with weight or reps" : `for ${name}`} ${PERIOD_WORDS[filters.period]}.`
      }
      chart={
        points.length < (metric === "strength" ? 2 : 1) ? null : metric === "strength" ? (
          <Chart kind="line" points={strength.points} label={summary} tick={formatPercent} color={color} {...pick} />
        ) : (
          <Chart
            kind="bar"
            points={
              daily
                ? week7.points.map((item) => ({ date: item.date, value: shown(item.value) }))
                : weekly.map((item) => ({
                    date: item.date,
                    value: shown(item.value),
                    line: item.trend === null ? null : shown(item.trend),
                    faded: item.partial,
                  }))
            }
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
        { value: compact(toUnit(daily ? volume7 : totals.weeklyVolume, unit)), label: daily ? `${unit} in total` : `${unit} a week` },
      ]}
      extra={
        <>
          <MainLifts data={data} ids={lifts} period={filters.period} week={daily ? null : (point?.date ?? null)} onWholePeriod={() => setWeek(null)} />
          <MuscleTiles changes={groups} period={filters.period} />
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
