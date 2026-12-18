"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LAST_SYNC_ATTEMPT_KEY, SHORTCUT_CONNECTED_KEY, shortcutUrl, shouldAutoSync } from "@/lib/auto-sync";

/**
 * When Today opens and last night's Apple Health data hasn't arrived, starts the HIT Health Shortcut
 * once (at most every 30 minutes). Coming back to HIT reloads Today with the new data.
 */
export function AutoSync({ hasTodayData, connected: connectedOnServer }: { hasTodayData: boolean; connected: boolean }) {
  const router = useRouter();

  useEffect(() => {
    const connected = connectedOnServer || window.localStorage.getItem(SHORTCUT_CONNECTED_KEY) === "1";
    const raw = window.localStorage.getItem(LAST_SYNC_ATTEMPT_KEY);
    const lastAttempt = raw === null ? null : Number(raw);
    const now = Date.now();
    if (!shouldAutoSync({ connected, hasTodayData, lastAttempt: Number.isFinite(lastAttempt) ? lastAttempt : null, now })) {
      return;
    }
    window.localStorage.setItem(LAST_SYNC_ATTEMPT_KEY, String(now));
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    window.location.href = shortcutUrl({ returnTo: standalone ? undefined : `${window.location.origin}/today` });
  }, [hasTodayData, connectedOnServer]);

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
