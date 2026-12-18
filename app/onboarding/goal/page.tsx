import { Suspense } from "react";
import { GoalForm } from "@/components/screens/GoalForm";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { StepLabel } from "@/components/ui/StepLabel";
import { requireViewer } from "@/lib/viewer-server";

export default function GoalPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Your goal" />}>
      <GoalScreen />
    </Suspense>
  );
}

async function GoalScreen() {
  const viewer = await requireViewer();
  return (
    <LargeTitlePage title="Your goal">
      <StepLabel step={1} of={4} />
      <GoalForm initialGoal={viewer.settings.goal} />
    </LargeTitlePage>
  );
}
