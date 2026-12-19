import { Suspense } from "react";
import { ScheduleEditor } from "@/components/screens/ScheduleEditor";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { Row } from "@/components/ui/Row";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { requireOnboardedViewer } from "@/lib/viewer-server";

export default function PlanPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Plan" right={<SettingsLink />} />}>
      <PlanScreen />
    </Suspense>
  );
}

async function PlanScreen() {
  const viewer = await requireOnboardedViewer();
  return (
    <LargeTitlePage title="Plan" right={<SettingsLink />}>
      <InsetGroup header="Folder">
        <Row label="Folder" value={viewer.settings.folder_title ?? "None"} chevron href="/plan/folder" />
      </InsetGroup>
      <ScheduleEditor mode="plan" folderId={viewer.settings.folder_id} />
    </LargeTitlePage>
  );
}
