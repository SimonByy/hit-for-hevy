import { Suspense, type ReactNode } from "react";
import { AutoSync } from "@/components/screens/AutoSync";
import { RoughNightCard, SleepCard, UndoChoice } from "@/components/screens/TodayChoices";
import { TodayTargets } from "@/components/screens/TodayTargets";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { SyncButton } from "@/components/screens/SyncButton";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";
import { HevyDisconnectedError } from "@/lib/hevy/errors";
import { healthTexts } from "@/lib/health";
import { weekdayName } from "@/lib/dates";
import { isoWeekdayOf } from "@/lib/schedule";
import { loadRoutineTargets } from "@/lib/targets-server";
import { isRestChoice } from "@/lib/today";
import { loadTodayContext, targetOptionsOf, type TodayContext } from "@/lib/today-server";
import { lastBackupToday } from "@/lib/write-server";
import { requireOnboardedViewer } from "@/lib/viewer-server";

/**
 * Shown when the targets cannot be loaded: a Hevy problem, or a Hevy connection that has ended.
 * `top` (sleep and rough-night cards) still shows above the message.
 */
function TodayFailure({ title, error, top }: { title: string; error: unknown; top?: ReactNode }) {
  const disconnected = error instanceof HevyDisconnectedError;
  return (
    <LargeTitlePage title={title} right={<SyncButton />}>
      {top}
      <InsetGroup>
        <Row
          label={disconnected ? "Your Hevy connection has ended. Connect again." : "Could not load the targets. Try again."}
          destructive
        />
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
        <LargeTitlePage title="Today" right={<SyncButton />}>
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

  if (ctx.training && ctx.plan.routineId !== null && ctx.plan.title !== null) {
    return (
      <TodayRoutine
        userId={viewer.userId}
        ctx={ctx}
        routineId={ctx.plan.routineId}
        fallbackTitle={ctx.plan.title}
        unit={viewer.settings.unit}
        defaultStepKg={viewer.settings.weight_step_kg}
      />
    );
  }

  const next = ctx.nextTraining;
  const moved = isRestChoice(ctx.stored) ? (ctx.stored as "move" | "skip") : null;
  return (
    <LargeTitlePage title="Rest day" right={<SyncButton />}>
      {sleepCard(ctx)}
      <InsetGroup>
        <Row
          label="Next training"
          value={next ? `${weekdayName(isoWeekdayOf(next.date))}: ${next.title}` : "None scheduled"}
        />
      </InsetGroup>
      {moved !== null ? <UndoChoice stored={moved} /> : null}
    </LargeTitlePage>
  );
}

type TodayRoutineProps = {
  userId: string;
  ctx: TodayContext;
  routineId: string;
  fallbackTitle: string;
  unit: "kg" | "lb";
  defaultStepKg: number;
};

/** The "Last night" card: manual rating plus the Apple Health line. Shown on training and rest days. */
function sleepCard(ctx: TodayContext) {
  return (
    <>
      <AutoSync hasTodayData={ctx.health !== null && ctx.health.sleepMinutes !== null} />
      <SleepCard
        date={ctx.today}
        rating={ctx.rating}
        healthTexts={ctx.health ? healthTexts({ sleep_minutes: ctx.health.sleepMinutes, hrv_ms: ctx.health.hrvMs, resting_hr: ctx.health.restingHr }) : []}
      />
    </>
  );
}

async function TodayRoutine({ userId, ctx, routineId, fallbackTitle, unit, defaultStepKg }: TodayRoutineProps) {
  const top = (
    <>
      {sleepCard(ctx)}
      {ctx.panel && ctx.rough.trigger !== null ? (
        <RoughNightCard
          trigger={ctx.rough.trigger}
          stored={ctx.stored}
          moveSummary={ctx.move && ctx.move.ok ? ctx.move.summary : null}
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
    return <TodayFailure title={fallbackTitle} error={error} top={top} />;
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
    />
  );
}
