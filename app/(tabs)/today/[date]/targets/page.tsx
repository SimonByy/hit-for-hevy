import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlanPreview } from "@/components/screens/PlanPreview";
import { BackLink } from "@/components/ui/BackLink";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";
import { dayHref, dayLabel, dayOffset, dayWord, earlierSameRoutine, isDateParam, PREVIEW_DAYS_AHEAD } from "@/lib/days";
import { effectiveDay } from "@/lib/schedule";
import { loadRoutinePreview } from "@/lib/targets-server";
import { loadTodayContext, type TodayContext } from "@/lib/today-server";
import { requireOnboardedViewer } from "@/lib/viewer-server";

/** The targets of a later day, as two plans: Rough night and Good night. Nothing is written to Hevy here. */
export default function DayTargetsPage({ params }: { params: Promise<{ date: string }> }) {
  return (
    <Suspense
      fallback={
        <LargeTitlePage title="">
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        </LargeTitlePage>
      }
    >
      {params.then(({ date }) => (
        <DayTargetsScreen date={date} />
      ))}
    </Suspense>
  );
}

async function DayTargetsScreen({ date }: { date: string }) {
  const viewer = await requireOnboardedViewer();
  if (!isDateParam(date)) notFound();
  let ctx: TodayContext;
  try {
    ctx = await loadTodayContext(viewer.userId);
  } catch {
    return (
      <LargeTitlePage title="Could not load this day">
        <InsetGroup>
          <Row label="Check your connection and try again." />
        </InsetGroup>
      </LargeTitlePage>
    );
  }
  const offset = dayOffset(ctx.today, date);
  if (offset < 1 || offset > PREVIEW_DAYS_AHEAD) notFound();
  const plan = effectiveDay(date, ctx.weekly, ctx.overrides);
  if (plan.routineId === null || plan.title === null) notFound();

  const back = <BackLink href={dayHref(ctx.today, date)} label={dayLabel(ctx.today, date)} />;
  const earlier = earlierSameRoutine(ctx.today, date, plan.routineId, ctx.weekly, ctx.overrides, ctx.logged);
  if (earlier !== null) {
    return (
      <LargeTitlePage title={plan.title} left={back}>
        <InsetGroup footer={`They depend on ${dayWord(ctx.today, earlier.date)}'s ${earlier.title}.`}>
          <Row label="Targets" value={`After ${dayWord(ctx.today, earlier.date)}`} />
        </InsetGroup>
      </LargeTitlePage>
    );
  }

  let preview: Awaited<ReturnType<typeof loadRoutinePreview<"match" | "none">>>;
  try {
    preview = await loadRoutinePreview(
      viewer.userId,
      plan.routineId,
      { badNightDates: ctx.badNightDates, badNightsInARow: 0 },
      ["match", "none"] as const,
    );
  } catch {
    return (
      <LargeTitlePage title={plan.title} left={back}>
        <InsetGroup>
          <Row label="Could not load the targets. Try again." />
        </InsetGroup>
      </LargeTitlePage>
    );
  }

  return (
    <LargeTitlePage title={preview.routine.title} left={back}>
      <PlanPreview
        rough={preview.byChoice.match}
        good={preview.byChoice.none}
        unit={viewer.settings.unit}
        dayWord={dayWord(ctx.today, date)}
      />
    </LargeTitlePage>
  );
}
