import { Suspense } from "react";
import { PlanCalendar } from "@/components/screens/PlanCalendar";
import { RotationEditor } from "@/components/screens/RotationEditor";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { RetryRow } from "@/components/ui/RetryRow";
import { Row } from "@/components/ui/Row";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { Spinner } from "@/components/ui/Spinner";
import { listRoutines } from "@/lib/hevy/client";
import { HevyDisconnectedError } from "@/lib/hevy/errors";
import { planDays } from "@/lib/plan-days";
import { loadRotationState } from "@/lib/rotation-server";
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
  const [state, all] = await Promise.all([loadRotationState(userId, timezone, today), listRoutines(userId)]);
  if (state.hevyError !== null) throw state.hevyError;
  const routines = all.filter((routine) => settings.folder_id === null || routine.folder_id === settings.folder_id);
  const { slots, days, workouts } = state;
  return { today, slots, routines, days: planDays({ slots, days, workouts, today, timezone, unit: settings.unit, routines }) };
}

async function PlanScreen() {
  const viewer = await requireOnboardedViewer();
  const plan = await loadPlan(viewer).catch((error: unknown) => ({ error }));
  const folder = (
    <InsetGroup>
      <Row label="Folder in Hevy" value={viewer.settings.folder_title ?? "None"} chevron href="/plan/folder" />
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
          <PlanCalendar days={plan.days} today={plan.today}>
            {folder}
            <RotationEditor mode="plan" routines={plan.routines.map(({ id, title }) => ({ id, title }))} slots={plan.slots} />
          </PlanCalendar>
        )}
        {"error" in plan ? folder : null}
      </div>
    </LargeTitlePage>
  );
}
