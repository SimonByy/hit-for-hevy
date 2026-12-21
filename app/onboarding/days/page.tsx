import { Suspense } from "react";
import { RotationEditor } from "@/components/screens/RotationEditor";
import { BackLink } from "@/components/ui/BackLink";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { RetryRow } from "@/components/ui/RetryRow";
import { Row } from "@/components/ui/Row";
import { StepLabel } from "@/components/ui/StepLabel";
import { listRoutines } from "@/lib/hevy/client";
import { loadPlanSettings } from "@/lib/rotation-server";
import type { Slot } from "@/lib/rotation";
import { requireViewer, type Viewer } from "@/lib/viewer-server";

/** Up to this many routines, the folder itself is a good first rotation. */
const PREFILL_MAX = 7;

export default function DaysPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Your rotation" />}>
      <DaysScreen />
    </Suspense>
  );
}

async function loadEditor({ userId, settings }: Viewer) {
  const [all, stored] = await Promise.all([listRoutines(userId), loadPlanSettings(userId).then((plan) => plan.rotation)]);
  const routines = all
    .filter((routine) => settings.folder_id === null || routine.folder_id === settings.folder_id)
    .map(({ id, title }) => ({ id, title }));
  const first: Slot[] = routines.length <= PREFILL_MAX ? routines.map(({ id, title }) => ({ routineId: id, title })) : [];
  return { routines, slots: stored.length > 0 ? stored : first };
}

async function DaysScreen() {
  const viewer = await requireViewer();
  const editor = await loadEditor(viewer).catch(() => null);
  return (
    <LargeTitlePage title="Your rotation" left={<BackLink href="/onboarding/folder" />}>
      <StepLabel step={3} of={4} />
      {editor === null ? (
        <InsetGroup>
          <Row label="Could not load your routines from Hevy." />
          <RetryRow />
        </InsetGroup>
      ) : (
        <RotationEditor mode="onboarding" {...editor} />
      )}
    </LargeTitlePage>
  );
}
