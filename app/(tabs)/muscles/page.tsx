import { Suspense } from "react";
import { MusclesScreen } from "@/components/screens/MusclesScreen";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { SettingsLink } from "@/components/ui/SettingsLink";
import { requireOnboardedViewer } from "@/lib/viewer-server";

export default function MusclesPage() {
  return (
    <LargeTitlePage title="Muscles" right={<SettingsLink />}>
      <Suspense>
        <MusclesContent />
      </Suspense>
    </LargeTitlePage>
  );
}

async function MusclesContent() {
  await requireOnboardedViewer();
  return <MusclesScreen />;
}
