"use client";

import { useEffect, useState } from "react";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { apiRequest } from "@/lib/client-api";
import type { HealthStatus } from "@/lib/health-server";

const CHECK_MS = 4000;
const GIVE_UP_MS = 10 * 60 * 1000;

/**
 * Tells the user whether their data really arrived, so nobody has to guess after setting it up.
 * Checks every few seconds while the page is visible, until something newer than `since` comes in.
 */
export function HealthArrival({ since, waiting }: { since: string | null; waiting: string }) {
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const arrived = status !== null && status.lastReceivedAt !== null && status.lastReceivedAt !== since;

  useEffect(() => {
    if (arrived) return;
    const stopAt = Date.now() + GIVE_UP_MS;
    let busy = false;
    async function check() {
      if (Date.now() > stopAt) window.clearInterval(timer);
      if (busy || document.visibilityState === "hidden" || Date.now() > stopAt) return;
      busy = true;
      const result = await apiRequest<HealthStatus>("/api/health/status");
      busy = false;
      if (result.ok) setStatus(result.data);
    }
    const timer = window.setInterval(() => void check(), CHECK_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [arrived]);

  return (
    <InsetGroup footer={arrived ? undefined : waiting}>
      <div role="status" className="flex min-h-[44px] items-center justify-between gap-3 px-4 py-[11px] text-[17px]">
        <span className="text-label">Your data</span>
        <span className={`tnum text-right ${arrived ? "text-success" : "text-secondary"}`}>
          {arrived ? status.texts.join(" · ") || "Received" : "Nothing yet"}
        </span>
      </div>
    </InsetGroup>
  );
}
