import { Suspense } from "react";
import { OnboardingHealth } from "@/components/screens/OnboardingHealth";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { StepLabel } from "@/components/ui/StepLabel";
import { requireViewer } from "@/lib/viewer-server";

export default function OnboardingHealthPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Apple Health" />}>
      <HealthStep />
    </Suspense>
  );
}

async function HealthStep() {
  await requireViewer();
  return (
    <LargeTitlePage title="Apple Health" left={<BackLink href="/onboarding/days" />}>
      <StepLabel step={4} of={4} />
      <OnboardingHealth />
    </LargeTitlePage>
  );
}
