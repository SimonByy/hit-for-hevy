"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "@/lib/client-api";
import type { Goal } from "@/lib/viewer-types";
import { BottomBar } from "@/components/ui/BottomBar";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

const GOALS = [
  { value: "cut", label: "Cut" },
  { value: "maintain", label: "Maintain" },
  { value: "bulk", label: "Bulk" },
] as const satisfies readonly { value: Goal; label: string }[];

const GOAL_TEXT: Record<Goal, string> = {
  cut: "Keep your strength while eating less.",
  maintain: "Keep progressing steadily.",
  bulk: "Push for more reps and weight.",
};

/** English (US) is also a common phone language elsewhere, so the time zone has to be American too. */
const usesPounds = () => /^(America|US)\/|^Pacific\/Honolulu$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Onboarding step 1: pick a training goal, then continue to the routine folder. */
export function GoalForm({ initialGoal }: { initialGoal: Goal | null }) {
  const router = useRouter();
  const [goal, setGoal] = useState<Goal>(initialGoal ?? "maintain");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onContinue() {
    setSaving(true);
    setError(null);
    const result = await apiRequest("/api/settings", {
      method: "PUT",
      body: {
        goal,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        // First time only. Everyone can switch in Settings.
        ...(initialGoal === null && navigator.language === "en-US" && usesPounds() ? { unit: "lb" } : {}),
      },
    });
    if (!result.ok) {
      setError(result.message);
      setSaving(false);
      return;
    }
    // Next keeps this page's state when you navigate away and come back (Activity): reset it.
    setSaving(false);
    router.push("/onboarding/folder");
  }

  return (
    <>
      <div className="mx-4 mb-6">
        <div className="rounded-[10px] bg-group p-4">
          <SegmentedControl
            label="Goal"
            options={GOALS}
            value={goal}
            onChange={setGoal}
            disabled={saving}
          />
        </div>
        <div className="px-4 pt-2 text-[13px] leading-[18px] text-secondary">{GOAL_TEXT[goal]}</div>
      </div>

      {error ? (
        <InsetGroup>
          <Row label={error} />
        </InsetGroup>
      ) : null}

      <BottomBar>
        <PrimaryButton onClick={onContinue} disabled={saving}>
          Continue
        </PrimaryButton>
      </BottomBar>
    </>
  );
}
