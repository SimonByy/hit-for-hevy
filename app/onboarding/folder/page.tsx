import { Suspense } from "react";
import { FolderPicker } from "@/components/screens/FolderPicker";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { StepLabel } from "@/components/ui/StepLabel";
import { requireViewer } from "@/lib/viewer-server";

export default function FolderPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Your routines" />}>
      <FolderScreen />
    </Suspense>
  );
}

async function FolderScreen() {
  const viewer = await requireViewer();
  return (
    <LargeTitlePage title="Your routines" left={<BackLink href="/onboarding/goal" />}>
      <StepLabel step={2} of={4} />
      <FolderPicker
        mode="onboarding"
        currentFolderId={viewer.settings.folder_id}
        currentFolderTitle={viewer.settings.folder_title}
      />
    </LargeTitlePage>
  );
}
