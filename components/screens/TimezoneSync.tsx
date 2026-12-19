"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { apiRequest } from "@/lib/client-api";

const CHECK_EVERY_MS = 10 * 60_000;
let checked: { timezone: string; at: number } | null = null;

/**
 * Keeps the stored time zone right for someone who travels, so "today" changes at their own midnight. Compares
 * with the server, because another device of theirs can have stored another zone.
 */
export function TimezoneSync() {
  const router = useRouter();
  useEffect(() => {
    const check = async () => {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (document.visibilityState !== "visible" || !timezone) return;
      if (checked?.timezone === timezone && Date.now() - checked.at < CHECK_EVERY_MS) return;
      checked = { timezone, at: Date.now() };
      const stored = await apiRequest<{ settings: { timezone: string } }>("/api/settings");
      if (!stored.ok || stored.data.settings.timezone === timezone) return;
      const saved = await apiRequest("/api/settings", { method: "PUT", body: { timezone } });
      if (saved.ok) router.refresh();
    };
    const onVisible = () => void check();
    onVisible();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);
  return null;
}
