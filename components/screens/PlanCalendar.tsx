"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { TodayHits } from "@/components/screens/TodayHits";
import { TrainAnyway } from "@/components/screens/TrainAnyway";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { weekdayName } from "@/lib/dates";
import { apiRequest } from "@/lib/client-api";
import type { Hits } from "@/lib/hits";
import type { DoneWorkout, PlanDay } from "@/lib/plan-days";
import { formatDay } from "@/lib/progress-format";
import type { WeightUnit } from "@/lib/units";

/**
 * A week strip with the plan per day. Tap a day to see its workout right below, again to close it. Then the
 * rest of the page (`children`). What to do today is on Today, so here today only links to it. `days` starts on a Monday.
 */
export function PlanCalendar({
  days,
  today,
  unit,
  extra,
  fixedDays,
  children,
}: {
  days: readonly PlanDay[];
  today: string;
  unit: WeightUnit;
  /** The workouts to pick from when today is a rest day. */
  extra: readonly { routineId: string; title: string }[];
  fixedDays: boolean;
  children: ReactNode;
}) {
  const weeks = Math.floor(days.length / 7);
  const weekOf = (date: string) => Math.max(0, Math.floor(days.findIndex((day) => day.date === date) / 7));
  const [picked, setPicked] = useState<string | null>(null);
  const [week, setWeek] = useState(() => weekOf(today));
  // The page can stay open past midnight.
  const [openedOn, setOpenedOn] = useState(today);
  if (openedOn !== today) {
    setOpenedOn(today);
    setPicked(null);
    setWeek(weekOf(today));
  }

  const shown = days.slice(week * 7, week * 7 + 7);
  const day = days.find((candidate) => candidate.date === picked) ?? null;
  const first = shown[0]?.date ?? today;
  const last = shown[6]?.date ?? today;

  function turn(by: -1 | 1) {
    setWeek(week + by);
    setPicked(null);
  }

  const arrow = "flex h-11 w-11 items-center justify-center text-secondary active:opacity-50 disabled:opacity-30";
  return (
    <>
      <section aria-label="Week" className="mx-4 mb-6 rounded-[14px] bg-group pb-2">
        <div className="flex items-center justify-between">
          <button type="button" className={arrow} disabled={week === 0} onClick={() => turn(-1)} aria-label="Previous week">
            <ChevronLeft size={20} strokeWidth={2.25} aria-hidden="true" />
          </button>
          <h2 className="tnum text-[15px] font-semibold text-label">
            {first.slice(0, 7) === last.slice(0, 7) ? Number(first.slice(8)) : formatDay(first)} – {formatDay(last)}
          </h2>
          <button type="button" className={arrow} disabled={week === weeks - 1} onClick={() => turn(1)} aria-label="Next week">
            <ChevronRight size={20} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>
        <ul className="grid grid-cols-7 px-1">
          {shown.map((item, i) => (
            <li key={item.date}>
              <button
                type="button"
                aria-pressed={item.date === picked}
                aria-label={`${weekdayName(i + 1)} ${formatDay(item.date)}${item.date === today ? ", today" : ""}: ${item.spoken}`}
                onClick={() => setPicked(item.date === picked ? null : item.date)}
                className={`flex w-full flex-col items-center rounded-[10px] py-2 ${item.date === picked ? "bg-fill" : "active:bg-fill"}`}
              >
                <span className="text-[11px] leading-[13px] font-medium text-secondary">{weekdayName(i + 1).slice(0, 3)}</span>
                <span
                  className={`tnum mt-1 flex h-8 w-8 items-center justify-center rounded-full text-[17px] ${item.date === today ? "bg-accent font-semibold text-on-accent" : "text-label"}`}
                >
                  {Number(item.date.slice(8))}
                </span>
                <span className="mt-1 flex h-5 items-center gap-0.5 text-[15px] leading-[20px]">
                  {item.state === "done" ? <Check size={12} strokeWidth={3.5} className="text-success" aria-hidden="true" /> : null}
                  <span
                    className={
                      item.state === "done"
                        ? "font-semibold text-label"
                        : item.state === "planned"
                          ? "font-semibold text-accent"
                          : "text-secondary"
                    }
                  >
                    {item.mark}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div aria-live="polite">{day !== null ? (
          <>
            <DayDetail key={day.date} day={day} isToday={day.date === today} unit={unit} />
            {day.date === today && day.state === "rest" ? <TrainAnyway workouts={extra} fixedDays={fixedDays} /> : null}
          </>
        ) : null}</div>
      {children}
    </>
  );
}

function DayDetail({ day, isToday, unit }: { day: PlanDay; isToday: boolean; unit: WeightUnit }) {
  const done = day.workouts.filter((workout) => workout.done);
  const planned = day.workouts.filter((workout) => !workout.done);
  if (day.workouts.length === 0) {
    return (
      <InsetGroup header={day.label}>
        <Row label={day.state === "rest" ? "Rest day" : "No workout logged"} />
      </InsetGroup>
    );
  }
  return (
    <>
      {done.length > 0 ? <DoneWorkouts key={JSON.stringify([day.date, done])} date={day.date} label={day.label} done={done} unit={unit} /> : null}
      {planned.map((workout, i) => isToday ? (
        <InsetGroup key={i} header={i === 0 && done.length === 0 ? day.label : undefined}>
          <Row label={<span className="font-semibold">{workout.title}</span>} value="Open Today" href="/today" chevron />
        </InsetGroup>
      ) : (
        <InsetGroup key={i} header={i === 0 && done.length === 0 ? day.label : undefined}>
          <Row label={<span className="font-semibold">{workout.title}</span>} value="Planned" />
          {workout.exercises.length > 0 ? (
            <ul className="px-4 py-2">
              {workout.exercises.map((exercise, n) => (
                <li key={n} className="flex items-baseline justify-between gap-3 py-1 text-[15px] leading-[20px]">
                  <span className="min-w-0 text-label">{exercise.title}</span>
                  <span className="tnum shrink-0 text-right text-secondary">
                    {exercise.sets} {exercise.sets === 1 ? "set" : "sets"}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {workout.targets === null ? null : workout.targets.href !== null ? (
            <Row label="Targets" href={workout.targets.href} chevron />
          ) : (
            <Row label="Targets" value={workout.targets.after} />
          )}
        </InsetGroup>
      ))}
    </>
  );
}

/** The logged workouts of a day, like on Today: the sets at once, the hits a moment later. */
function DoneWorkouts({ date, label, done, unit }: { date: string; label: string; done: DoneWorkout[]; unit: WeightUnit }) {
  const [hits, setHits] = useState<Hits[] | null>(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    if (!checking) return;
    let left = false;
    void apiRequest<{ workouts: Hits[] }>(`/api/hits?date=${date}`).then((result) => {
      if (left) return;
      // Without an answer, or when a workout was added or removed in Hevy just now, the sets still show.
      if (result.ok && result.data.workouts.length === done.length) setHits(result.data.workouts);
      setChecking(false);
    });
    return () => {
      left = true;
    };
  }, [checking, date, done.length]);
  return done.map((workout, i) => (
    <TodayHits key={i} header={i === 0 ? label : undefined} title={workout.title} hits={hits?.[i] ?? workout.sets} unit={unit} checking={checking} date={date} />
  ));
}
