import { Suspense, type ReactNode } from "react";
import { AutoSync } from "@/components/screens/AutoSync";
import { DayNav, DayRings } from "@/components/screens/DayParts";
import { RoughNightCard, SleepCard, UndoChoice } from "@/components/screens/TodayChoices";
import { TodayHits } from "@/components/screens/TodayHits";
import { TodayTargets } from "@/components/screens/TodayTargets";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { SyncButton } from "@/components/screens/SyncButton";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";
import { HevyApiError, HevyDisconnectedError } from "@/lib/hevy/errors";
import { loadHits, withoutTargets, workoutOfToday } from "@/lib/hits-server";
import { weekdayName } from "@/lib/dates";
import { nextDateOfRoutine } from "@/lib/days";
import { isoWeekdayOf } from "@/lib/schedule";
import { loadRoutineTargets } from "@/lib/targets-server";
import { isRestChoice } from "@/lib/today";
import { loadTodayContext, targetOptionsOf, type TodayContext } from "@/lib/today-server";
import { lastBackupToday } from "@/lib/write-server";
import type { WeightUnit } from "@/lib/units";
import { requireOnboardedViewer } from "@/lib/viewer-server";
import type { HevyWorkout } from "@/lib/workout-data";

/**
 * Shown when the targets cannot be loaded: a Hevy problem, or a Hevy connection that has ended.
 * `top` (rings, sleep and rough-night cards) still shows above the message.
 */
function TodayFailure({
  title,
  error,
  top,
  center,
  shortcutConnected = false,
}: {
  title: string;
  error: unknown;
  top?: ReactNode;
  center?: ReactNode;
  shortcutConnected?: boolean;
}) {
  const disconnected = error instanceof HevyDisconnectedError;
  // Only the routine itself can be missing here: it was deleted in Hevy but is still in the rotation.
  const deleted = error instanceof HevyApiError && error.status === 404;
  return (
    <LargeTitlePage title={title} center={center} left={<SyncButton connected={shortcutConnected} />} right={<SettingsLink />}>
      {top}
      <InsetGroup>
        {deleted ? (
          <>
            <Row label="This routine no longer exists in Hevy." />
            <Row label="Change your rotation" href="/plan" chevron />
          </>
        ) : (
          <Row label={disconnected ? "Your Hevy connection has ended. Connect again." : "Could not load the targets. Try again."} />
        )}
      </InsetGroup>
      {disconnected ? (
        <div className="mx-4">
          <PrimaryButton href="/connect">Sign in with Hevy</PrimaryButton>
        </div>
      ) : null}
    </LargeTitlePage>
  );
}

export default function TodayPage() {
  return (
    <Suspense
      fallback={
        <LargeTitlePage title="Today" left={<SyncButton />} right={<SettingsLink />}>
          <InsetGroup>
            <div className="flex min-h-[44px] items-center gap-3 px-4 py-[11px] text-[17px] text-secondary">
              <Spinner />
              <span>Loading targets…</span>
            </div>
          </InsetGroup>
        </LargeTitlePage>
      }
    >
      <TodayScreen />
    </Suspense>
  );
}

async function TodayScreen() {
  const viewer = await requireOnboardedViewer();
  let ctx: TodayContext;
  try {
    ctx = await loadTodayContext(viewer.userId);
  } catch (error) {
    return <TodayFailure title="Today" error={error} />;
  }
  const center = <DayNav ctx={ctx} date={ctx.today} />;

  if (ctx.hevyError !== null) {
    return (
      <TodayFailure title="Today" error={ctx.hevyError} top={lastNight(ctx)} center={center} shortcutConnected={ctx.shortcutConnected} />
    );
  }

  if (ctx.training && ctx.plan.routineId !== null && ctx.plan.title !== null) {
    if (ctx.logged) {
      return (
        <TodayDone
          userId={viewer.userId}
          ctx={ctx}
          routineId={ctx.plan.routineId}
          title={ctx.plan.title.trim()}
          unit={viewer.settings.unit}
          center={center}
        />
      );
    }
    return (
      <TodayRoutine
        userId={viewer.userId}
        ctx={ctx}
        routineId={ctx.plan.routineId}
        fallbackTitle={ctx.plan.title}
        unit={viewer.settings.unit}
        defaultStepKg={viewer.settings.weight_step_kg}
        center={center}
      />
    );
  }

  const next = ctx.nextTraining;
  const moved = isRestChoice(ctx.stored) ? (ctx.stored as "move" | "skip") : null;
  return (
    <LargeTitlePage title={ctx.hasRotation ? "Rest day" : "Today"} center={center} left={<SyncButton connected={ctx.shortcutConnected} />} right={<SettingsLink />}>
      {lastNight(ctx)}
      <InsetGroup>
        {next ? (
          <Row label="Next training" value={`${weekdayName(isoWeekdayOf(next.date))}: ${next.title}`} />
        ) : (
          <Row label="Set up your rotation" href="/plan" chevron />
        )}
      </InsetGroup>
      {moved !== null ? <UndoChoice stored={moved} /> : null}
    </LargeTitlePage>
  );
}

/** The "Last night" rings, plus "How do you feel?" while it can still change today's plan. */
function lastNight(ctx: TodayContext, withRating = true) {
  return (
    <>
      <AutoSync hasTodayData={ctx.health !== null && ctx.health.sleepMinutes !== null} connected={ctx.shortcutConnected} />
      <DayRings ctx={ctx} date={ctx.today} />
      {withRating ? <SleepCard date={ctx.today} rating={ctx.rating} /> : null}
    </>
  );
}

/** Today's routine is already in Hevy: which targets were hit and what was done, then what comes next. */
function TodayDone({
  userId,
  ctx,
  routineId,
  title,
  unit,
  center,
}: {
  userId: string;
  ctx: TodayContext;
  routineId: string;
  title: string;
  unit: WeightUnit;
  center: ReactNode;
}) {
  const nextDate = nextDateOfRoutine(ctx.today, routineId, ctx.days);
  const next = ctx.nextTraining;
  const workout = workoutOfToday(ctx, routineId, title);
  return (
    <LargeTitlePage title={title} center={center} left={<SyncButton connected={ctx.shortcutConnected} />} right={<SettingsLink />}>
      {lastNight(ctx, false)}
      {workout !== null ? (
        <Suspense fallback={<TodayHits title={title} hits={withoutTargets(workout)} unit={unit} checking />}>
          <CheckedHits userId={userId} ctx={ctx} routineId={routineId} title={title} unit={unit} workout={workout} />
        </Suspense>
      ) : (
        <TodayHits title={title} hits={{ exercises: [], hit: 0, total: 0 }} unit={unit} />
      )}
      {next !== null || nextDate !== null ? (
        <InsetGroup>
          {next ? <Row label="Next training" value={`${weekdayName(isoWeekdayOf(next.date))}: ${next.title}`} /> : null}
          {nextDate !== null ? <Row label={`Next ${title} targets`} href={`/today/${nextDate}/targets`} chevron /> : null}
        </InsetGroup>
      ) : null}
    </LargeTitlePage>
  );
}

/** Needs the history of every exercise from Hevy, so it comes in after the rest of the page. */
async function CheckedHits({
  userId,
  ctx,
  routineId,
  title,
  unit,
  workout,
}: {
  userId: string;
  ctx: TodayContext;
  routineId: string;
  title: string;
  unit: WeightUnit;
  workout: HevyWorkout;
}) {
  // Without targets the sets themselves still show.
  const hits = await loadHits(userId, ctx, routineId, workout).catch(() => withoutTargets(workout));
  return <TodayHits title={title} hits={hits} unit={unit} />;
}

type TodayRoutineProps = {
  userId: string;
  ctx: TodayContext;
  routineId: string;
  fallbackTitle: string;
  unit: "kg" | "lb";
  defaultStepKg: number;
  center: ReactNode;
};

async function TodayRoutine({ userId, ctx, routineId, fallbackTitle, unit, defaultStepKg, center }: TodayRoutineProps) {
  const top = (
    <>
      {lastNight(ctx)}
      {ctx.panel && ctx.rough.trigger !== null ? (
        <RoughNightCard
          trigger={ctx.rough.trigger}
          stored={ctx.stored}
          routineTitle={fallbackTitle}
        />
      ) : null}
    </>
  );

  let loaded: Awaited<ReturnType<typeof loadRoutineTargets>> & { initialBackupId: string | null };
  try {
    const targets = await loadRoutineTargets(userId, routineId, targetOptionsOf(ctx));
    const backup = await lastBackupToday(userId, routineId);
    loaded = { ...targets, initialBackupId: backup?.id ?? null };
  } catch (error) {
    return <TodayFailure title={fallbackTitle} error={error} top={top} center={center} shortcutConnected={ctx.shortcutConnected} />;
  }

  return (
    <TodayTargets
      routineId={routineId}
      title={loaded.routine.title}
      unit={unit}
      defaultStepKg={defaultStepKg}
      exercises={loaded.exercises}
      initialBackupId={loaded.initialBackupId}
      top={top}
      center={center}
      shortcutConnected={ctx.shortcutConnected}
    />
  );
}
