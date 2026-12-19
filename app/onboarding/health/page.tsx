import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GuideDone } from "@/components/screens/GuideDone";
import { HealthDeviceChoice } from "@/components/screens/HealthDeviceChoice";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { StepLabel } from "@/components/ui/StepLabel";
import { requireViewer } from "@/lib/viewer-server";

export default function OnboardingHealthPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Your sleep" />}>
      <HealthStep />
    </Suspense>
  );
}

async function HealthStep() {
  const viewer = await requireViewer();
  // Reached directly: send the user to the first step that is still missing.
  if (viewer.settings.goal === null) redirect("/onboarding/goal");
  if (viewer.settings.folder_id === null) redirect("/onboarding/folder");
  return (
    <LargeTitlePage title="Your sleep" left={<BackLink href="/onboarding/days" />}>
      <StepLabel step={4} of={4} />
      <HealthDeviceChoice base="/onboarding/health" />
      <GuideDone onboarding skip />
    </LargeTitlePage>
  );
}
