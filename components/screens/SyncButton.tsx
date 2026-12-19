"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { LAST_SYNC_ATTEMPT_KEY } from "@/lib/auto-sync";
import { startShortcut } from "@/lib/start-shortcut";

/**
 * Top-right sync button on Today: runs the HIT Health Shortcut again, for when a watch syncs the night
 * later than usual. `connected` comes from the server, so Safari and the Home Screen app agree.
 */
export function SyncButton({ connected = false }: { connected?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!connected) return null;

  async function sync() {
    setBusy(true);
    setError(null);
    window.localStorage.setItem(LAST_SYNC_ATTEMPT_KEY, String(Date.now()));
    setError(await startShortcut({ returnToToday: true }));
    setBusy(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void sync()}
        disabled={busy}
        aria-label="Sync Apple Health"
        className="flex h-11 w-11 items-center justify-center text-accent active:opacity-50 disabled:opacity-40"
      >
        <RefreshCw width={22} height={22} strokeWidth={2} aria-hidden="true" />
      </button>
      {error !== null ? (
        <p role="alert" className="absolute top-full right-0 w-56 text-right text-[13px] leading-[18px] text-label">
          {error}
        </p>
      ) : null}
    </div>
  );
}
