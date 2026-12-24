"use client";

import { Check } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ProgressNotice } from "@/components/screens/ProgressNotice";
import { ShareButton } from "@/components/screens/ShareButton";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { apiRequest } from "@/lib/client-api";
import { compact, formatDay, formatPercent, formatSet, toUnit } from "@/lib/progress-format";
import { useProgress } from "@/lib/progress-store";
import { addDays } from "@/lib/schedule";
import { weekCard } from "@/lib/share";
import { weekStart } from "@/lib/stats";
import { weekRecap } from "@/lib/week";
import type { ProgressData } from "@/lib/workouts-server";

const WEEKS = [
  { value: "this", label: "This week" },
  { value: "last", label: "Last week" },
] as const;
type Which = (typeof WEEKS)[number]["value"];
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

export function WeekScreen({ startWith }: { startWith: Which }) {
  const { data, importing, error } = useProgress();
  const [which, setWhich] = useState<Which>(startWith);
  if (data === null) return <ProgressNotice first importing={importing} error={error} />;
  const start = addDays(weekStart(data.today), which === "last" ? -7 : 0);
  return (
    <>
      <ProgressNotice importing={importing} error={error} />
      <div className="pb-4">
        <SegmentedControl label="Week" options={WEEKS} value={which} onChange={setWhich} />
      </div>
      <WeekView key={start} data={data} start={start} ready={importing === null} />
    </>
  );
}

type Targets = { hit: number; total: number };

function WeekView({ data, start, ready }: { data: ProgressData; start: string; ready: boolean }) {
  const { unit, today } = data;
  const week = useMemo(() => weekRecap(data.workouts, data.exercises, start), [data, start]);
  // undefined = still asking Hevy, null = no answer.
  const [targets, setTargets] = useState<Targets | null | undefined>(undefined);
  const { workouts } = week;
  useEffect(() => {
    if (workouts === 0) return;
    let left = false;
    void apiRequest<Targets>(`/api/week?start=${start}`).then((result) => {
      if (!left) setTargets(result.ok && result.data.total > 0 ? result.data : null);
    });
    return () => {
      left = true;
    };
  }, [start, workouts]);
  const card = useMemo(() => (targets === undefined ? null : weekCard(week, targets, unit)), [week, targets, unit]);

  const tiles = [
    { value: targets === undefined && workouts > 0 ? "…" : targets ? `${targets.hit}/${targets.total}` : "–", label: "Targets hit" },
    { value: String(week.sets), label: week.sets === 1 ? "Set" : "Sets" },
    { value: compact(toUnit(week.volumeKg, unit)), label: `Volume (${unit})` },
  ];
  return (
    <div className="-mx-4">
      <section aria-label="Week" className="mx-4 rounded-[18px] bg-group px-4 py-4">
        <p className="tnum text-[15px] leading-[20px] text-secondary">
          {formatDay(week.start)} – {formatDay(week.end)}
        </p>
        <p className="tnum text-[34px] leading-[41px] font-bold text-label">
          {workouts === 0 ? "No workouts yet" : `${workouts} ${workouts === 1 ? "workout" : "workouts"}`}
        </p>
        <ul className="mt-3 grid grid-cols-7">
          {week.trained.map((done, i) => {
            const date = addDays(week.start, i);
            return (
              <li key={date} aria-label={`${formatDay(date)}: ${done ? "trained" : "no workout"}`} className="flex flex-col items-center gap-1.5">
                <span aria-hidden="true" className={`text-[13px] leading-[18px] ${date === today ? "font-bold text-label" : "text-secondary"}`}>
                  {DAYS[i]}
                </span>
                <span aria-hidden="true" className={`flex h-8 w-8 items-center justify-center rounded-full ${done ? "bg-accent text-on-accent" : "bg-fill"}`}>
                  {done ? <Check size={18} strokeWidth={3} /> : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {workouts === 0 ? null : (
        <>
          <dl className="mx-4 mt-2 mb-6 grid grid-cols-3 gap-2">
            {tiles.map(({ value, label }) => (
              <div key={label} className="flex flex-col-reverse justify-end rounded-[14px] bg-group px-3 py-3">
                <dt className="text-[13px] leading-[17px] text-secondary">{label}</dt>
                <dd className="tnum text-[20px] leading-[25px] font-bold text-label">{value}</dd>
              </div>
            ))}
          </dl>
          {week.best !== null ? (
            <InsetGroup header="Biggest step" footer="Best set compared with the 4 weeks before.">
              <Row label={week.best.title} value={<span className="font-semibold text-label">{formatPercent(week.best.percent)}</span>} />
            </InsetGroup>
          ) : null}
          {week.prs.length > 0 ? (
            <InsetGroup header={`${week.prs.length} ${week.prs.length === 1 ? "new record" : "new records"}`}>
              {week.prs.map(({ id, title, set }) => (
                <Row key={id} label={title} value={formatSet(set, unit)} />
              ))}
            </InsetGroup>
          ) : null}
          {card !== null && ready ? (
            <InsetGroup>
              <ShareButton card={card} label="Share week" />
            </InsetGroup>
          ) : null}
        </>
      )}
    </div>
  );
}
