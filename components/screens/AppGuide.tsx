"use client";

import { useState, type ReactNode } from "react";
import { GuideDone } from "@/components/screens/GuideDone";
import { HealthArrival } from "@/components/screens/HealthArrival";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { StepBadge } from "@/components/ui/StepBadge";
import { connectAppKey } from "@/lib/health-connect-client";

// Steps and button names follow the app's own guides (docs/usage.md of both repositories, December 2026).
const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=com.owen282000.lifedashboard";
const F_DROID = "https://f-droid.org/packages/com.owen282000.lifedashboard/";
const APP_STORE = "https://apps.apple.com/app/id6824075761";

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 px-4 py-[11px]">
      <StepBadge number={number} />
      <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5 text-[15px] leading-[20px] text-secondary">
        <h2 className="text-[17px] leading-[22px] text-label">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function StoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="flex min-h-[44px] items-center text-[17px] text-accent active:opacity-60">
      {children}
    </a>
  );
}

/** A value to paste into the other app, with its own Copy button. */
function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-[18px] text-secondary">{label}</p>
        <p className="font-mono text-[13px] leading-[18px] break-all text-label select-all">{value}</p>
        {copied === "failed" ? (
          <p role="alert" className="text-[13px] leading-[18px] text-secondary">
            Press and hold the text to copy it.
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`Copy ${label}`}
        className="flex min-h-[44px] shrink-0 items-center text-[17px] font-semibold text-accent active:opacity-60"
      >
        {copied === "yes" ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** Life Dashboard, for Android (Health Connect) and as the other way on iPhone (Apple Health). */
export function AppGuide({
  platform,
  onboarding,
  since,
  appUrl,
}: {
  platform: "android" | "iphone";
  onboarding: boolean;
  since: string | null;
  appUrl: string;
}) {
  const android = platform === "android";
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createKey() {
    setBusy(true);
    setError(null);
    const result = await connectAppKey();
    setBusy(false);
    if (result.ok) setKey(result.data.token);
    else setError(result.message);
  }

  return (
    <>
      <p className="px-4 pb-5 text-[15px] leading-[20px] text-secondary">
        {android
          ? "Your watch app writes your sleep to Health Connect. The app Life Dashboard sends it to HIT. You set it up once."
          : "The app Life Dashboard reads Apple Health and sends your sleep to HIT. You set it up once."}{" "}
        It is open source and not made by us.
      </p>

      <InsetGroup>
        <Step number={1} title="Install Life Dashboard">
          {android ? (
            <>
              <p>Paid on Google Play, where it is called Health Data for Home Assistant. Free on F-Droid. You don&apos;t need Home Assistant.</p>
              <p>Needs Android 9 or newer.</p>
              <StoreLink href={GOOGLE_PLAY}>Open Google Play</StoreLink>
              <StoreLink href={F_DROID}>Open F-Droid</StoreLink>
            </>
          ) : (
            <>
              <p>A paid app. The App Store calls it Health Data for Home Assistant; you don&apos;t need Home Assistant.</p>
              <StoreLink href={APP_STORE}>Open the App Store</StoreLink>
            </>
          )}
        </Step>
        {android ? (
          <Step number={2} title="Let your watch app share sleep">
            <p>Samsung Health: Settings, Health Connect. Allow sleep and heart rate.</p>
            <p>Garmin Connect: Settings, Connected Apps, Health Connect. Needs Android 14.</p>
            <p>Other apps: look for Health Connect in their settings.</p>
          </Step>
        ) : null}
        <Step number={android ? 3 : 2} title="Add HIT">
          <p>Open Life Dashboard and skip its setup. On the Health tab, tap Use your own server.</p>
          <CopyField label="Webhook URL" value={`${appUrl}/api/health`} />
          <p>{android ? "Paste it and tap Add webhook." : "Paste it as the webhook URL and add it."}</p>
        </Step>
        <Step number={android ? 4 : 3} title="Add your key">
          <p>
            {android ? "On the page of that address, under Headers," : "Tap the address. Under Custom Headers,"} tap Add a header.
          </p>
          {key === null ? (
            <button
              type="button"
              onClick={() => void createKey()}
              disabled={busy}
              className="flex min-h-[44px] items-center self-start text-[17px] font-semibold text-accent active:opacity-60 disabled:opacity-40"
            >
              Create my key
            </button>
          ) : (
            <>
              <CopyField label="Header name" value="Authorization" />
              <CopyField label="Header value" value={`Bearer ${key}`} />
              <p>Shown once. A new key replaces this one.</p>
            </>
          )}
          {error !== null ? (
            <p role="alert" className="text-label">
              {error}
            </p>
          ) : null}
          <p>Tap Save, open the address again and tap Send test. It should say it was delivered.</p>
        </Step>
        <Step number={android ? 5 : 4} title="Choose what to send">
          <p>
            Open What to send. {android ? "Tap None, then turn on" : "Choose Custom and leave on"} only Sleep, Resting heart rate and
            Heart rate variability. Allow access when asked{android ? ", also in the background" : ""}.
          </p>
        </Step>
        <Step number={android ? 6 : 5} title="Sync">
          <p>Tap Sync Now on the Health tab. After this it syncs by itself.</p>
          {android ? <p>Stops after a while? Set the battery use of Life Dashboard to Unrestricted in your phone&apos;s settings.</p> : null}
        </Step>
      </InsetGroup>

      {key !== null ? (
        <HealthArrival since={since} waiting="Appears here after Sync Now, once your phone has sleep for last night." />
      ) : null}

      <GuideDone onboarding={onboarding} skip={onboarding && key === null} />
    </>
  );
}
