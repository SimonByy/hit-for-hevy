import { Suspense } from "react";
import { GoalsScreen } from "@/components/screens/GoalsScreen";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { requireOnboardedViewer } from "@/lib/viewer-server";

export default function GoalsPage() {
  return (
    <LargeTitlePage title="Goals" right={<SettingsLink />}>
      <Suspense>
        <GoalsContent />
      </Suspense>
    </LargeTitlePage>
  );
}

async function GoalsContent() {
  await requireOnboardedViewer();
  return <GoalsScreen />;
}
