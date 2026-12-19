"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { HealthAccessHelp } from "@/components/screens/HealthAccessHelp";
import { HealthDeviceChoice } from "@/components/screens/HealthDeviceChoice";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DestructiveButton } from "@/components/ui/DestructiveButton";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { apiRequest } from "@/lib/client-api";
import type { HealthStatus } from "@/lib/health-server";

/** Sleep and health in Settings: the phone choice, or the status of the connection. */
export function HealthSettings({ initial }: { initial: HealthStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  async function disconnect() {
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/health/disconnect", { method: "POST" });
    setBusy(false);
    setAsking(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  if (!initial.connected) return <HealthDeviceChoice base="/settings/health" />;

  return (
    <>
      <InsetGroup header="Status">
        <div className="px-4 py-[11px]">
          <div className="flex min-h-[22px] items-center justify-between gap-3 text-[17px]">
            <span className="text-label">Last data</span>
            <span className="tnum text-right text-secondary">{initial.lastReceivedLabel ?? "Waiting for the first night"}</span>
          </div>
          {initial.texts.length > 0 ? (
            <p className="tnum pt-1 text-[13px] leading-[18px] text-secondary">{initial.texts.join(" · ")}</p>
          ) : null}
        </div>
      </InsetGroup>

      <InsetGroup header="Set up again">
        <Row label="iPhone" value="Apple Health" href="/settings/health/iphone" chevron />
        <Row label="Android" value="Health Connect" href="/settings/health/android" chevron />
      </InsetGroup>
      {initial.usesShortcut ? <HealthAccessHelp /> : null}

      {error !== null ? (
        <p role="alert" className="px-8 pb-4 text-center text-[15px] leading-[20px] text-label">
          {error}
        </p>
      ) : null}

      <div className="mx-4">
        <DestructiveButton onClick={() => setAsking(true)} disabled={busy}>
          Disconnect health data
        </DestructiveButton>
      </div>

      <BottomSheet open={asking} onClose={() => !busy && setAsking(false)} title="Disconnect health data?">
        <div className="px-4">
          <p className="pb-4 text-center text-[15px] leading-[20px] text-secondary">
            This deletes your keys and all sleep, HRV and heart rate data. Your own ratings stay.
          </p>
          <DestructiveButton onClick={() => void disconnect()} disabled={busy}>
            Disconnect and delete
          </DestructiveButton>
          <button
            type="button"
            onClick={() => setAsking(false)}
            disabled={busy}
            className="mt-2 flex h-[50px] w-full items-center justify-center rounded-[12px] text-[17px] font-semibold text-accent active:bg-fill disabled:opacity-40"
          >
            Cancel
          </button>
        </div>
      </BottomSheet>
    </>
  );
}
