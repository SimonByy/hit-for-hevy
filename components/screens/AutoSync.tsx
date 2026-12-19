"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LAST_SYNC_ATTEMPT_KEY, shouldAutoSync } from "@/lib/auto-sync";
import { startShortcut } from "@/lib/start-shortcut";

/**
 * When Today opens and last night's Apple Health data hasn't arrived, starts the HIT Health Shortcut
 * once (at most every 30 minutes). Coming back to HIT reloads Today with the new data.
 */
export function AutoSync({ hasTodayData, connected }: { hasTodayData: boolean; connected: boolean }) {
  const router = useRouter();

  useEffect(() => {
    const raw = window.localStorage.getItem(LAST_SYNC_ATTEMPT_KEY);
    const lastAttempt = raw === null ? null : Number(raw);
    const now = Date.now();
    if (!shouldAutoSync({ connected, hasTodayData, lastAttempt: Number.isFinite(lastAttempt) ? lastAttempt : null, now })) {
      return;
    }
    window.localStorage.setItem(LAST_SYNC_ATTEMPT_KEY, String(now));
    void startShortcut({ returnToToday: true }).then((error) => {
      // Nothing was started: try again the next time Today opens.
      if (error !== null) window.localStorage.removeItem(LAST_SYNC_ATTEMPT_KEY);
    });
  }, [hasTodayData, connected]);

  useEffect(() => {
    if (hasTodayData) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [hasTodayData, router]);

  return null;
}
