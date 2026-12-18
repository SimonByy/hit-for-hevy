import { Suspense } from "react";
import { HealthSettings } from "@/components/screens/HealthSettings";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { getEnv } from "@/lib/env";
import { loadHealthStatus } from "@/lib/health-server";
import { requireOnboardedViewer } from "@/lib/viewer-server";

const BACK = <BackLink href="/settings" label="Settings" />;

export default function AppleHealthPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Apple Health" left={BACK} />}>
      <AppleHealthScreen />
    </Suspense>
  );
}

async function AppleHealthScreen() {
  const viewer = await requireOnboardedViewer();
  const status = await loadHealthStatus(viewer.userId);
  return (
    <LargeTitlePage title="Apple Health" left={BACK}>
      <HealthSettings initial={status} appUrl={getEnv().NEXT_PUBLIC_APP_URL} />
    </LargeTitlePage>
  );
}
