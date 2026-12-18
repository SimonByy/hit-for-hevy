"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { LAST_SYNC_ATTEMPT_KEY, SHORTCUT_CONNECTED_KEY, shortcutUrl } from "@/lib/auto-sync";

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

/**
 * Top-right sync button on Today: runs the HIT Health Shortcut again, for when a watch syncs the night
 * later than usual. Only shown once the Shortcut is connected on this device.
 */
export function SyncButton() {
  const router = useRouter();
  const connected = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(SHORTCUT_CONNECTED_KEY) === "1",
    () => false,
  );

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  if (!connected) return null;

  function sync() {
    window.localStorage.setItem(LAST_SYNC_ATTEMPT_KEY, String(Date.now()));
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    window.location.href = shortcutUrl({ returnTo: standalone ? undefined : `${window.location.origin}/today` });
  }

  return (
    <button
      type="button"
      onClick={sync}
      aria-label="Sync Apple Health"
      className="flex h-11 w-11 items-center justify-center text-accent active:opacity-50"
    >
      <RefreshCw width={22} height={22} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
