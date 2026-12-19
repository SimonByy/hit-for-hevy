"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { apiRequest } from "@/lib/client-api";

/**
 * Bottom button of the health step and its guides. In onboarding it also finishes the onboarding.
 * skip: nothing is set up yet, so it is a quiet "Not now" that doesn't compete with the steps above.
 */
export function GuideDone({ onboarding, skip = false }: { onboarding: boolean; skip?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish() {
    if (onboarding) {
      setBusy(true);
      setError(null);
      const result = await apiRequest("/api/onboarding/complete", { method: "POST" });
      // Next keeps this page's state when you navigate away and come back (Activity): always reset it.
      setBusy(false);
      if (!result.ok) {
        setError(result.message);
        return;
      }
    }
    router.push(onboarding ? "/today" : "/settings/health");
    router.refresh();
  }

  return (
    <BottomBar>
      {error !== null ? (
        <p role="alert" className="pb-2 text-[15px] leading-[20px] text-label">
          {error}
        </p>
      ) : null}
      {skip ? (
        <button
          type="button"
          onClick={() => void finish()}
          disabled={busy}
          className="flex h-[50px] w-full items-center justify-center text-[17px] text-accent active:opacity-60 disabled:opacity-40"
        >
          Not now
        </button>
      ) : (
        <PrimaryButton onClick={() => void finish()} disabled={busy}>
          Done
        </PrimaryButton>
      )}
    </BottomBar>
  );
}
