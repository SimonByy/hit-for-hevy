import { Suspense } from "react";
import { ProgressScreen } from "@/components/screens/ProgressScreen";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { requireOnboardedViewer } from "@/lib/viewer-server";

export default function ProgressPage() {
  return (
    <LargeTitlePage title="Progress" right={<SettingsLink />}>
      <Suspense>
        <ProgressContent />
      </Suspense>
    </LargeTitlePage>
  );
}

async function ProgressContent() {
  await requireOnboardedViewer();
  return <ProgressScreen />;
}
