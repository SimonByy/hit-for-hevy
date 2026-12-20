import { Suspense } from "react";
import { ReminderSettings } from "@/components/screens/ReminderSettings";
import { SettingsForm } from "@/components/screens/SettingsForm";
import { LastTabLink } from "@/components/ui/LastTabLink";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { Row } from "@/components/ui/Row";
import { StatusDot } from "@/components/ui/StatusDot";
import { healthStatusLabel } from "@/lib/health-status";
import { loadHealthStatus } from "@/lib/health-server";
import { requireOnboardedViewer } from "@/lib/viewer-server";

export default function SettingsPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Settings" left={<LastTabLink />} />}>
      <SettingsScreen />
    </Suspense>
  );
}

async function SettingsScreen() {
  const viewer = await requireOnboardedViewer();
  const health = await loadHealthStatus(viewer.userId);
  const healthLabel = healthStatusLabel(health);
  return (
    <LargeTitlePage title="Settings" left={<LastTabLink />}>
      <SettingsForm
        healthSection={
          <>
            <ReminderSettings initialTime={viewer.settings.reminder_time} />
            <InsetGroup header="Sleep data">
              <Row
                label="Sleep and heart rate"
                value={
                  healthLabel === "Connected" ? (
                    <span className="inline-flex items-center gap-2 text-success">
                      <StatusDot />
                      Connected
                    </span>
                  ) : (
                    healthLabel
                  )
                }
                chevron
                href="/settings/health"
              />
            </InsetGroup>
          </>
        }
        initial={{
          goal: viewer.settings.goal,
          unit: viewer.settings.unit,
          rep_min: viewer.settings.rep_min,
          rep_max: viewer.settings.rep_max,
          weight_step_kg: viewer.settings.weight_step_kg,
          advise_warmups: viewer.settings.advise_warmups,
        }}
        hevyUsername={viewer.hevyUsername}
      />
    </LargeTitlePage>
  );
}
