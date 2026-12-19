"use client";

import { Check, ChevronLeft, ChevronRight, CircleCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { weekdayName } from "@/lib/dates";
import type { PlanDay } from "@/lib/plan-days";
import { formatDay } from "@/lib/progress-format";

/**
 * A week strip with the plan per day. Tap a day to see its workout right below, again to close it. Then the
 * rest of the page (`children`), and today's workout at the bottom. `days` starts on a Monday.
 */
export function PlanCalendar({ days, today, children }: { days: readonly PlanDay[]; today: string; children: ReactNode }) {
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
  const now = days.find((candidate) => candidate.date === today) ?? null;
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
      <div aria-live="polite">{day !== null ? <DayDetail day={day} /> : null}</div>
      {children}
      {now !== null && picked !== today ? <DayDetail day={now} /> : null}
    </>
  );
}

function DayDetail({ day }: { day: PlanDay }) {
  if (day.workouts.length === 0) {
    return (
      <InsetGroup header={day.label}>
        <Row label={day.state === "rest" ? "Rest day" : "No workout logged"} />
      </InsetGroup>
    );
  }
  return day.workouts.map((workout, i) => (
    <InsetGroup key={i} header={i === 0 ? day.label : undefined}>
      <Row
        label={
          <span className="flex items-center gap-2 font-semibold">
            {workout.done ? <CircleCheck size={22} strokeWidth={2} className="shrink-0 text-success" aria-hidden="true" /> : null}
            {workout.title}
          </span>
        }
        value={workout.done ? "Done" : "Planned"}
      />
      {workout.exercises.length > 0 ? (
        <ul className="px-4 py-2">
          {workout.exercises.map((exercise, n) => (
            <li key={n} className="flex items-baseline justify-between gap-3 py-1 text-[15px] leading-[20px]">
              <span className="min-w-0 text-label">{exercise.title}</span>
              <span className="tnum shrink-0 text-right text-secondary">
                {exercise.details.map((detail, line) => (
                  <span key={line} className="block">
                    {detail}
                  </span>
                ))}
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
  ));
}
