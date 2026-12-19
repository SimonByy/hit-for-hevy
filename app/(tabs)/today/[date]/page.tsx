import { CircleCheck } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { DayNav, DayRings } from "@/components/screens/DayParts";
import { SyncButton } from "@/components/screens/SyncButton";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";
import { DAYS_AHEAD, DAYS_BACK, dayOffset, dayWord, earlierSameRoutine, isDateParam, workoutsOn } from "@/lib/days";
import { planOn } from "@/lib/rotation";
import { loadTodayContext, type TodayContext } from "@/lib/today-server";
import { requireOnboardedViewer } from "@/lib/viewer-server";

/** Another day than today, a week back or ahead: what was done, or what is planned. */
export default function DayPage({ params }: { params: Promise<{ date: string }> }) {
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
        <DayScreen date={date} />
      ))}
    </Suspense>
  );
}

async function DayScreen({ date }: { date: string }) {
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
  if (offset === 0) redirect("/today");
  if (offset < -DAYS_BACK || offset > DAYS_AHEAD) notFound();

  const plan = planOn(ctx.days, date);
  const center = <DayNav ctx={ctx} date={date} />;
  const sync = <SyncButton connected={ctx.shortcutConnected} />;

  if (ctx.hevyError !== null) {
    return (
      <LargeTitlePage title="Could not load this day" center={center} left={sync} right={<SettingsLink />}>
        <DayRings ctx={ctx} date={date} />
        <InsetGroup>
          <Row label="Hevy could not be reached. Try again." />
        </InsetGroup>
      </LargeTitlePage>
    );
  }

  if (offset < 0) {
    const done = workoutsOn(date, ctx.recentWorkouts, ctx.timezone);
    const title = done[0]?.title ?? "No workout";
    return (
      <LargeTitlePage title={title} center={center} left={sync} right={<SettingsLink />}>
        <DayRings ctx={ctx} date={date} />
        {done.length > 0 ? (
          <InsetGroup>
            {done.map((workout, i) => (
              <Row
                key={`${i}-${workout.start_time}`}
                label={
                  <span className="flex items-center gap-3">
                    <CircleCheck size={22} strokeWidth={2} className="shrink-0 text-success" aria-hidden="true" />
                    {workout.title} done
                  </span>
                }
                value="In Hevy"
              />
            ))}
          </InsetGroup>
        ) : null}
      </LargeTitlePage>
    );
  }

  const title = plan.title ?? "Rest day";
  const earlier =
    plan.routineId !== null ? earlierSameRoutine(ctx.today, date, plan.routineId, ctx.days, ctx.logged) : null;
  return (
    <LargeTitlePage title={title} center={center} left={sync} right={<SettingsLink />}>
      <DayRings ctx={ctx} date={date} />
      {plan.routineId !== null && plan.title !== null ? (
        earlier !== null ? (
          <InsetGroup footer={`They depend on ${dayWord(ctx.today, earlier.date)}'s ${earlier.title}.`}>
            <Row label={`${plan.title} targets`} value={`After ${dayWord(ctx.today, earlier.date)}`} />
          </InsetGroup>
        ) : (
          <InsetGroup>
            <Row label={`${plan.title} targets`} href={`/today/${date}/targets`} chevron />
          </InsetGroup>
        )
      ) : null}
    </LargeTitlePage>
  );
}
