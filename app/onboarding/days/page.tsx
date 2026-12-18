import { Suspense } from "react";
import { ScheduleEditor } from "@/components/screens/ScheduleEditor";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { StepLabel } from "@/components/ui/StepLabel";
import { requireViewer } from "@/lib/viewer-server";

export default function DaysPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Your week" />}>
      <DaysScreen />
    </Suspense>
  );
}

async function DaysScreen() {
  const viewer = await requireViewer();
  return (
    <LargeTitlePage title="Your week" left={<BackLink href="/onboarding/folder" />}>
      <StepLabel step={3} of={4} />
      <ScheduleEditor mode="onboarding" folderId={viewer.settings.folder_id} />
    </LargeTitlePage>
  );
}
