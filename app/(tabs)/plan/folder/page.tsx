import { Suspense } from "react";
import { FolderPicker } from "@/components/screens/FolderPicker";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { requireOnboardedViewer } from "@/lib/viewer-server";

export default function PlanFolderPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Folder" />}>
      <PlanFolderScreen />
    </Suspense>
  );
}

async function PlanFolderScreen() {
  const viewer = await requireOnboardedViewer();
  return (
    <LargeTitlePage title="Folder" left={<BackLink href="/plan" label="Plan" />}>
      <FolderPicker
        mode="plan"
        currentFolderId={viewer.settings.folder_id}
        currentFolderTitle={viewer.settings.folder_title}
      />
    </LargeTitlePage>
  );
}
