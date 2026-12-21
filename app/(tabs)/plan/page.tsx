import { Suspense } from "react";
import { PlanCalendar } from "@/components/screens/PlanCalendar";
import { PlanEditor } from "@/components/screens/PlanEditor";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { RetryRow } from "@/components/ui/RetryRow";
import { Row } from "@/components/ui/Row";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { Spinner } from "@/components/ui/Spinner";
import { getDb } from "@/lib/db";
import { listRoutineFolders, listRoutines } from "@/lib/hevy/client";
import { HevyDisconnectedError } from "@/lib/hevy/errors";
import { planDays } from "@/lib/plan-days";
import { renameSlots, workoutsOf } from "@/lib/rotation";
import { loadRotationState, savePlan } from "@/lib/rotation-server";
import { readClock } from "@/lib/targets-server";
import { requireOnboardedViewer, type Viewer } from "@/lib/viewer-server";

export default function PlanPage() {
  return (
    <Suspense
      fallback={
        <LargeTitlePage title="Plan" right={<SettingsLink />}>
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        </LargeTitlePage>
      }
    >
      <PlanScreen />
    </Suspense>
  );
}

async function loadPlan({ userId, timezone, settings }: Viewer) {
  const { localDate: today } = await readClock(timezone);
  const [first, all, folders] = await Promise.all([
    loadRotationState(userId, timezone, today),
    listRoutines(userId),
    // Only for the name: the plan also shows without it.
    listRoutineFolders(userId).catch(() => []),
  ]);
  if (first.hevyError !== null) throw first.hevyError;

  // Names can change in Hevy. Keep the stored ones the same, so Today and the settings follow.
  const folderTitle = folders.find((folder) => folder.id === settings.folder_id)?.title ?? settings.folder_title;
  if (folderTitle !== settings.folder_title) {
    await getDb().from("settings").update({ folder_title: folderTitle }).eq("user_id", userId);
  }
  const rotation = renameSlots(first.plan.rotation, all);
  const week = renameSlots(first.plan.week, all);
  const renamed = (rotation !== null || week !== null) && (await savePlan(userId, { rotation: rotation ?? undefined, week: week ?? undefined }));
  const state = renamed ? await loadRotationState(userId, timezone, today) : first;
  if (state.hevyError !== null) throw state.hevyError;

  const routines = all.filter((routine) => settings.folder_id === null || routine.folder_id === settings.folder_id);
  const { plan, slots, days, workouts } = state;
  return {
    today,
    plan,
    // Only on a real rest day: a moved or skipped workout has its own Undo on Today.
    extra: state.putOff ? [] : workoutsOf(slots),
    routines,
    folderTitle,
    days: planDays({ slots, days, workouts, today, timezone, routines }),
  };
}

async function PlanScreen() {
  const viewer = await requireOnboardedViewer();
  const plan = await loadPlan(viewer).catch((error: unknown) => ({ error }));
  const folder = (
    <InsetGroup>
      <Row label="Folder in Hevy" value={("error" in plan ? viewer.settings.folder_title : plan.folderTitle) ?? "None"} chevron href="/plan/folder" />
    </InsetGroup>
  );
  return (
    <LargeTitlePage title="Plan" right={<SettingsLink />}>
      <div className="-mx-4">
        {"error" in plan ? (
          <InsetGroup>
            {plan.error instanceof HevyDisconnectedError ? (
              <Row label="Your Hevy connection has ended. Sign in again." href="/connect" chevron />
            ) : (
              <Row label="Could not load your plan from Hevy." />
            )}
            <RetryRow />
          </InsetGroup>
        ) : (
          <PlanCalendar days={plan.days} today={plan.today} unit={viewer.settings.unit} extra={plan.extra} fixedDays={plan.plan.mode === "week"}>
            {folder}
            <PlanEditor
              mode={plan.plan.mode}
              routines={plan.routines.map(({ id, title }) => ({ id, title }))}
              rotation={plan.plan.rotation}
              week={plan.plan.week}
            />
          </PlanCalendar>
        )}
        {"error" in plan ? folder : null}
      </div>
    </LargeTitlePage>
  );
}
