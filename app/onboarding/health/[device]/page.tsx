import { Suspense } from "react";
import { HealthGuide } from "@/components/screens/HealthGuide";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";

export default function OnboardingHealthGuidePage({ params }: { params: Promise<{ device: string }> }) {
  return (
    <Suspense fallback={<LargeTitlePage title="">{null}</LargeTitlePage>}>
      {params.then(({ device }) => (
        <HealthGuide device={device} onboarding={true} />
      ))}
    </Suspense>
  );
}
