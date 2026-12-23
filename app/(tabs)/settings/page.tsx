import { Suspense } from "react";
import { ReminderSettings } from "@/components/screens/ReminderSettings";
import { SettingsForm } from "@/components/screens/SettingsForm";
import { LastTabLink } from "@/components/ui/LastTabLink";
import { Fold } from "@/components/ui/Fold";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { Row } from "@/components/ui/Row";
import { StatusDot } from "@/components/ui/StatusDot";
import { healthStatusLabel } from "@/lib/health-status";
import { loadHealthStatus } from "@/lib/health-server";
import { loadRepRanges } from "@/lib/rep-ranges-server";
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
  const [health, ranges] = await Promise.all([loadHealthStatus(viewer.userId), loadRepRanges(viewer.userId).catch(() => null)]);
  const healthLabel = healthStatusLabel(health);
  return (
    <LargeTitlePage title="Settings" left={<LastTabLink />}>
      <SettingsForm
        healthSection={
          <>
            <ReminderSettings initialTime={viewer.settings.reminder_time} initialWorkouts={viewer.settings.workout_alert} />
            <Fold title="Sleep data" summary={healthLabel}>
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
            </Fold>
          </>
        }
        initial={{
          unit: viewer.settings.unit,
          rep_min: viewer.settings.rep_min,
          rep_max: viewer.settings.rep_max,
          weight_step_kg: viewer.settings.weight_step_kg,
          advise_warmups: viewer.settings.advise_warmups,
          note_style: viewer.settings.note_style,
        }}
        customRanges={ranges?.size ?? null}
        hevyUsername={viewer.hevyUsername}
      />
    </LargeTitlePage>
  );
}
