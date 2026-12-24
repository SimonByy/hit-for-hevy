import { CircleCheck } from "lucide-react";
import { ShareButton } from "@/components/screens/ShareButton";
import { TargetHeld, TargetMark, TargetMissed } from "@/components/ui/TargetMark";
import { summaryOf, type Hits } from "@/lib/hits";
import { formatSet } from "@/lib/progress-format";
import { workoutCard } from "@/lib/share";
import type { WeightUnit } from "@/lib/units";

/** The finished workout: PRs first, then the targets, then every work set with its mark. */
export function TodayHits({
  title,
  hits,
  unit,
  checking = false,
  header,
  date,
}: {
  title: string;
  hits: Hits;
  unit: WeightUnit;
  checking?: boolean;
  /** The day, where the page doesn't say it. */
  header?: string;
  /** The day it was done, to share it. */
  date?: string;
}) {
  let order = 0;
  const { headline, rest } = summaryOf(hits);
  const card = checking || date === undefined ? null : workoutCard(title, date, hits, unit);
  return (
    <section aria-label={`${title} done`} className="mx-4 mb-6">
      {header ? <h2 className="px-4 pb-2 text-[13px] leading-[18px] uppercase text-secondary">{header}</h2> : null}
      <div className="inset-group overflow-hidden rounded-[14px] bg-group">
        <div className="flex min-h-[72px] items-center gap-3.5 px-4 py-3">
          {headline !== null ? (
            <TargetMark size={44} order={0} />
          ) : (
            <CircleCheck size={30} strokeWidth={2} className="shrink-0 text-success" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1" aria-live="polite">
            {headline !== null ? <p className="tnum text-[24px] leading-[29px] font-bold text-label">{headline}</p> : null}
            {rest !== null ? <p className="tnum text-[15px] leading-[20px] text-label">{rest}</p> : null}
            <p className={headline !== null ? "text-[15px] leading-[20px] text-secondary" : "text-[20px] leading-[25px] font-semibold text-label"}>
              {title} done
            </p>
            {checking ? <p className="text-[13px] leading-[18px] text-secondary">Checking your targets…</p> : null}
          </div>
        </div>
        {card !== null ? <ShareButton card={card} label="Share workout" /> : null}
        {hits.exercises.map((exercise, i) => (
          <div key={i} className="px-4 py-2.5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 text-[15px] leading-[20px] font-semibold text-label">{exercise.title}</h2>
              {exercise.pr ? (
                <span className="shrink-0 rounded-[6px] bg-accent px-1.5 text-[12px] leading-[20px] font-bold text-on-accent">PR</span>
              ) : null}
            </div>
            {exercise.sets.length > 0 ? (
              <ul>
                {exercise.sets.map(({ set, hit, held }, n) => (
                  <li key={n} className="tnum flex min-h-[32px] items-center gap-3 text-[15px] leading-[20px]">
                    <span className="w-11 shrink-0 text-secondary">Set {n + 1}</span>
                    <span className="min-w-0 flex-1 text-label">{formatSet(set, unit)}</span>
                    {hit === null ? null : hit ? <TargetMark size={22} order={++order} label="Target hit" /> : held ? <TargetHeld /> : <TargetMissed />}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
