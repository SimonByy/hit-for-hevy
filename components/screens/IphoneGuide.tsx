"use client";

import { useState } from "react";
import { GuideDone } from "@/components/screens/GuideDone";
import { HealthAccessHelp } from "@/components/screens/HealthAccessHelp";
import { HealthArrival } from "@/components/screens/HealthArrival";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { StepBadge } from "@/components/ui/StepBadge";
import { startShortcut } from "@/lib/start-shortcut";

/** Link to the published HIT Health Shortcut (iCloud). Empty until it is set in the environment. */
const SHORTCUT_LINK = (process.env.NEXT_PUBLIC_SHORTCUT_URL ?? "").trim();

const action = "flex min-h-[44px] items-center text-[17px] font-semibold text-accent active:opacity-60 disabled:opacity-40";

/** iPhone: add the HIT Health Shortcut once, connect it, and see the first data come in. */
export function IphoneGuide({ onboarding, since }: { onboarding: boolean; since: string | null }) {
  const [added, setAdded] = useState(false);
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    const message = await startShortcut({ returnToToday: false, connect: true });
    setBusy(false);
    setError(message);
    if (message === null) setLinked(true);
  }

  return (
    <>
      <InsetGroup footer="You do this once. After that, HIT gets your sleep by itself when you open it.">
        <div className="flex min-h-[44px] items-center gap-3 px-4 py-[11px]">
          <StepBadge number={1} done={added} />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] text-label">Add the Shortcut</p>
            <p className="text-[13px] leading-[18px] text-secondary">Shortcuts opens. Tap Add Shortcut there, then come back.</p>
          </div>
          {SHORTCUT_LINK === "" ? (
            <span className="text-[17px] text-secondary">Not available</span>
          ) : (
            <a href={SHORTCUT_LINK} onClick={() => setAdded(true)} className={action}>
              Add
            </a>
          )}
        </div>
        <div className="flex min-h-[44px] items-center gap-3 px-4 py-[11px]">
          <StepBadge number={2} done={linked} />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] text-label">Connect it</p>
            <p className="text-[13px] leading-[18px] text-secondary">Tap Allow each time your iPhone asks.</p>
          </div>
          <button type="button" onClick={() => void connect()} disabled={busy} className={action}>
            {linked ? "Again" : "Connect"}
          </button>
        </div>
      </InsetGroup>

      {error !== null ? (
        <p role="alert" className="px-8 pb-4 text-center text-[15px] leading-[20px] text-label">
          {error}
        </p>
      ) : null}

      {linked ? (
        <HealthArrival
          since={since}
          waiting="Stays empty when the Health app has no sleep for last night. You can finish: HIT tries again when you open Today."
        />
      ) : null}

      <HealthAccessHelp />

      <InsetGroup header="Another way" footer="A paid app, not made by us. Only if you don't want to use the Shortcut.">
        <Row
          label="Life Dashboard app"
          href={`${onboarding ? "/onboarding" : "/settings"}/health/iphone-app`}
          chevron
        />
      </InsetGroup>

      <GuideDone onboarding={onboarding} skip={onboarding && !linked} />
    </>
  );
}
