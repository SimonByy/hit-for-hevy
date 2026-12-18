"use client";

import { HeartPulse, Moon, Trash2, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { apiRequest } from "@/lib/client-api";

const POINTS: readonly { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Moon, title: "Sleep and recovery", text: "Sleep, heart rate variability and resting heart rate." },
  { icon: HeartPulse, title: "Only for your targets", text: "Compared only with your own last 28 days." },
  { icon: Trash2, title: "Yours to delete", text: "Kept 60 days. Disconnect deletes it all." },
];

/** Last onboarding step: Apple Health is optional. Both choices finish onboarding. */
export function OnboardingHealth() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish(next: string) {
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/onboarding/complete", { method: "POST" });
    if (!result.ok) {
      setError(result.message);
      setBusy(false);
      return;
    }
    // Next keeps this page's state when you navigate away and come back (Activity): reset it.
    setBusy(false);
    router.push(next);
  }

  return (
    <>
      <ul className="inset-group overflow-hidden rounded-[10px] bg-group">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3 px-4 py-[11px]">
            <Icon width={24} height={24} strokeWidth={2} aria-hidden="true" className="mt-0.5 shrink-0 text-secondary" />
            <span>
              <span className="block text-[17px] leading-[22px]">{title}</span>
              <span className="block text-[15px] leading-[20px] text-secondary">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="px-4 pt-2 text-[13px] leading-[18px] text-secondary">
        Optional. Without it, HIT works the same and you can tell it how you feel. This is not medical advice.
      </p>
      {error !== null ? (
        <p role="alert" className="px-4 pt-4 text-[15px] text-label">
          {error}
        </p>
      ) : null}

      <BottomBar>
        <PrimaryButton onClick={() => finish("/settings/health")} disabled={busy}>
          Connect Apple Health
        </PrimaryButton>
        <button
          type="button"
          onClick={() => finish("/today")}
          disabled={busy}
          className="mt-1 flex min-h-[44px] w-full items-center justify-center text-[17px] text-accent disabled:opacity-40"
        >
          Not now
        </button>
      </BottomBar>
    </>
  );
}
