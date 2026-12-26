import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlanPreview } from "@/components/screens/PlanPreview";
import { BackLink } from "@/components/ui/BackLink";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";
import { dayOffset, dayWord, earlierSameRoutine, isDateParam, PREVIEW_DAYS_AHEAD } from "@/lib/days";
import { layoffOf } from "@/lib/layoff";
import { planOn } from "@/lib/rotation";
import { loadRoutinePreview } from "@/lib/targets-server";
import { loadTodayContext, type TodayContext } from "@/lib/today-server";
import { requireOnboardedViewer } from "@/lib/viewer-server";

/** The targets of a later day, as two plans: Rough night and Good night. Nothing is written to Hevy here. */
export default function DayTargetsPage({
  params,
  searchParams,
}: {
  params: Promise<{ date: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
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
      {Promise.all([params, searchParams]).then(([{ date }, { from }]) => (
        <DayTargetsScreen date={date} backHref={from === "plan" ? "/plan" : "/today"} />
      ))}
    </Suspense>
  );
}

async function DayTargetsScreen({ date, backHref }: { date: string; backHref: string }) {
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
  const back = <BackLink href={backHref} />;
  if (ctx.hevyError !== null) {
    return (
      <LargeTitlePage title="Could not load this day" left={back}>
        <InsetGroup>
          <Row label="Hevy could not be reached. Try again." />
        </InsetGroup>
      </LargeTitlePage>
    );
  }
  const plan = planOn(ctx.days, date);
  if (plan.routineId === null || plan.title === null) notFound();

  const earlier = earlierSameRoutine(ctx.today, date, plan.routineId, ctx.days, ctx.logged);
  if (earlier !== null) {
    return (
      <LargeTitlePage title={plan.title} left={back}>
        <InsetGroup footer={`They depend on ${dayWord(ctx.today, earlier.date)}'s ${earlier.title}.`}>
          <Row label="Targets" value={`After ${dayWord(ctx.today, earlier.date)}`} />
        </InsetGroup>
      </LargeTitlePage>
    );
  }

  let preview: Awaited<ReturnType<typeof loadRoutinePreview<"match" | "none" | "ease">>>;
  // The first time after a break: easier, whatever the night was like.
  const layoff = layoffOf(plan.routineId, date, ctx.recentWorkouts, ctx.slots, ctx.timezone);
  try {
    preview = await loadRoutinePreview(
      viewer.userId,
      plan.routineId,
      { badNightDates: ctx.badNightDates, badNightsInARow: 0, layoff, easedDates: ctx.easedDates, workouts: ctx.recentWorkouts },
      ["match", "none", "ease"] as const,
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
        rough={layoff ? preview.byChoice.ease : preview.byChoice.match}
        good={layoff ? preview.byChoice.ease : preview.byChoice.none}
        unit={viewer.settings.unit}
        dayWord={dayWord(ctx.today, date)}
      />
    </LargeTitlePage>
  );
}
