import { notFound } from "next/navigation";
import { AppGuide } from "@/components/screens/AppGuide";
import { IphoneGuide } from "@/components/screens/IphoneGuide";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { getEnv } from "@/lib/env";
import { loadHealthStatus } from "@/lib/health-server";
import { requireOnboardedViewer, requireViewer } from "@/lib/viewer-server";

const TITLES: Record<string, string> = { iphone: "iPhone", android: "Android", "iphone-app": "Life Dashboard" };

/** The setup guide of one phone, in onboarding and in Settings. */
export async function HealthGuide({ device, onboarding }: { device: string; onboarding: boolean }) {
  const viewer = onboarding ? await requireViewer() : await requireOnboardedViewer();
  const title = Object.hasOwn(TITLES, device) ? TITLES[device] : undefined;
  if (title === undefined) notFound();
  const { lastReceivedAt } = await loadHealthStatus(viewer.userId);
  const base = onboarding ? "/onboarding/health" : "/settings/health";
  return (
    <LargeTitlePage title={title} left={<BackLink href={device === "iphone-app" ? `${base}/iphone` : base} />}>
      {device === "iphone" ? (
        <IphoneGuide onboarding={onboarding} since={lastReceivedAt} />
      ) : (
        <AppGuide
          platform={device === "android" ? "android" : "iphone"}
          onboarding={onboarding}
          since={lastReceivedAt}
          appUrl={getEnv().NEXT_PUBLIC_APP_URL}
        />
      )}
    </LargeTitlePage>
  );
}
