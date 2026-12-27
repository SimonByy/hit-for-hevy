"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BodyMap, StatusSwatch } from "@/components/screens/BodyMap";
import { ProgressNotice } from "@/components/screens/ProgressNotice";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Fold } from "@/components/ui/Fold";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { localDateString } from "@/lib/dates";
import { dayLabel } from "@/lib/days";
import {
  BODY_MUSCLE_KEYS,
  BODY_MUSCLES,
  bodyState,
  freshFrom,
  STATUS_COLOR,
  STATUS_LABEL,
  type BodyMuscle,
  type Freshness,
  type MuscleState,
} from "@/lib/freshness";
import { useProgress } from "@/lib/progress-store";
import type { ProgressData } from "@/lib/workouts-server";

export function MusclesScreen() {
  const { data, clockOffset, importing, error } = useProgress();
  const now = useNow(clockOffset);
  // Nothing in yet: an all-green body would be a wrong answer.
  if (data === null || (data.workouts.length === 0 && importing !== null)) return <ProgressNotice first importing={importing} error={error} />;
  return (
    <>
      <ProgressNotice importing={importing} error={error} />
      <MusclesView data={data} now={now} />
    </>
  );
}

/** The time on the server, moving on while the screen stays open. */
function useNow(offset: number): number {
  const [time, setTime] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setTime(Date.now());
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return time + offset;
}

const workSets = (count: number) => `${count} work ${count === 1 ? "set" : "sets"}`;

export function MusclesView({ data, now }: { data: Pick<ProgressData, "workouts" | "exercises" | "timezone">; now: number }) {
  const { muscles, notCounted } = useMemo(() => bodyState(data.workouts, data.exercises, now), [data, now]);
  const [open, setOpen] = useState<BodyMuscle | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const today = localDateString(new Date(now), data.timezone);

  return (
    <div className="-mx-4" onKeyDownCapture={() => setKeyboard(true)} onPointerDownCapture={() => setKeyboard(false)}>
      <section className="mx-4 mb-3 rounded-[10px] bg-group px-3 pt-4 pb-3">
        <BodyMap muscles={muscles} onOpen={setOpen} />
        <ul aria-label="Legend" className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] leading-[18px] text-label">
          {(Object.keys(STATUS_LABEL) as Freshness[]).map((status) => (
            <li key={status} className="flex items-center gap-1.5">
              <StatusSwatch status={status} />
              {STATUS_LABEL[status]}
            </li>
          ))}
        </ul>
      </section>
      <Fold title="All muscles" summary="As a list">
        {BODY_MUSCLE_KEYS.map((muscle) => (
          <Row
            key={muscle}
            label={BODY_MUSCLES[muscle]}
            value={
              <span className="flex items-center gap-2 text-[15px]">
                {STATUS_LABEL[muscles[muscle].status]}
                <StatusSwatch status={muscles[muscle].status} />
              </span>
            }
            chevron
            onClick={() => setOpen(muscle)}
          />
        ))}
      </Fold>
      <div className="mt-6">
        <HowItWorks />
      </div>
      {notCounted.length > 0 ? (
        <InsetGroup header="Not counted" footer="Hevy gives no muscle on this body for these exercises.">
          {notCounted.map((line) => (
            <ExerciseRow key={`${line.id} ${line.startedAt}`} title={line.title} detail={`${dayLabel(today, line.date)} · ${workSets(line.sets)}`} />
          ))}
        </InsetGroup>
      ) : null}
      <BottomSheet open={open !== null} onClose={() => setOpen(null)} title={open === null ? "" : BODY_MUSCLES[open]}>
        {/* A screen reader cannot tap next to the sheet. Only visible while a keyboard is used. */}
        <button
          type="button"
          onClick={() => setOpen(null)}
          className={keyboard ? "mx-4 mb-2 min-h-[44px] px-2 text-[17px] text-accent" : "sr-only"}
        >
          Close
        </button>
        {open === null ? null : <MuscleDetail state={muscles[open]} now={now} timezone={data.timezone} today={today} />}
      </BottomSheet>
    </div>
  );
}

function MuscleDetail({ state, now, timezone, today }: { state: MuscleState; now: number; timezone: string; today: string }) {
  const percent = Math.round(state.percent);
  return (
    <>
      <div className="px-4 pb-6">
        <p className="flex items-baseline justify-between gap-3">
          <span className="tnum text-[28px] leading-[34px] font-bold text-label">{percent}% fresh</span>
          <span className="flex items-center gap-1.5 text-[15px] text-label">
            <StatusSwatch status={state.status} />
            {STATUS_LABEL[state.status]}
          </span>
        </p>
        <div aria-hidden="true" className="mt-2 h-2.5 overflow-hidden rounded-full bg-fill">
          <div className="h-full rounded-full" style={{ width: `${percent}%`, background: STATUS_COLOR[state.status] }} />
        </div>
        <p className="tnum mt-2 text-[15px] leading-[20px] text-secondary">{freshFrom(state.hoursUntilFresh, now, timezone)}</p>
      </div>
      <InsetGroup header="Last 7 days">
        {state.loads.length === 0 ? (
          <Row label={<span className="text-secondary">No work sets for this muscle.</span>} />
        ) : (
          state.loads.map((load) => (
            <ExerciseRow
              key={`${load.id} ${load.startedAt}`}
              title={load.title}
              detail={`${dayLabel(today, load.date)} · ${workSets(load.sets)}`}
              value={load.direct ? "Direct" : "Assisting"}
            />
          ))
        )}
      </InsetGroup>
    </>
  );
}

function ExerciseRow({ title, detail, value }: { title: string; detail: string; value?: string }) {
  return (
    <Row
      label={
        <>
          <span className="block break-words">{title}</span>
          <span className="tnum block text-[13px] leading-[18px] text-secondary">{detail}</span>
        </>
      }
      value={value === undefined ? undefined : <span className="text-[15px]">{value}</span>}
    />
  );
}

function HowItWorks() {
  return (
    <InsetGroup header="How this works">
      <Explained
        href="https://doi.org/10.1007/s40279-025-02344-w"
        source="Pelland et al. (2026), Sports Medicine 56(2), 481-505"
      >
        Direct sets count as 1, assisting sets as 0.5.
      </Explained>
      <Explained href="https://doi.org/10.1186/s40798-023-00554-y" source="Refalo et al. (2023), Sports Medicine - Open 9:10">
        Six bench press sets were likely recovered from within 48 hours.
      </Explained>
      <Explained>Our estimate is more careful than this study: six sets take about 57 hours to turn green.</Explained>
      <Explained>The 16-hour half-life and the colors are our own estimate, not a research result. Not medical advice.</Explained>
    </InsetGroup>
  );
}

function Explained({ children, href, source }: { children: ReactNode; href?: string; source?: string }) {
  return (
    <div className="px-4 py-[11px] text-[15px] leading-[20px] text-label">
      <p>{children}</p>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="-mb-2 flex min-h-[44px] items-center gap-2 text-[13px] leading-[18px] text-accent active:opacity-60">
          <span className="min-w-0">
            {source}
            <span className="sr-only"> (opens in a new tab)</span>
          </span>
          <ExternalLink size={14} strokeWidth={2} aria-hidden="true" className="shrink-0" />
        </a>
      ) : null}
    </div>
  );
}
