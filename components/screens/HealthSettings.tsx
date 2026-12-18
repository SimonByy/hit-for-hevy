"use client";

import { useRouter } from "next/navigation";
import { Check, HeartPulse, Moon, Trash2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DestructiveButton } from "@/components/ui/DestructiveButton";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { SHORTCUT_CONNECTED_KEY, shortcutUrl } from "@/lib/auto-sync";
import { apiRequest } from "@/lib/client-api";
import type { HealthStatus } from "@/lib/health-server";

type Props = {
  initial: HealthStatus;
  /** The app's own address, for the webhook text of the other apps. */
  appUrl: string;
};

/** Link to the published HIT Health Shortcut (iCloud). Empty until it is set in the environment. */
const SHORTCUT_LINK = (process.env.NEXT_PUBLIC_SHORTCUT_URL ?? "").trim();

type View = "start" | "setup" | "connected";
type Sheet = "reconnect" | "disconnect" | "iphone" | "android" | null;

/** Apple Health screen: connect, set up the Shortcut, status, and the other apps. */
export function HealthSettings({ initial, appUrl }: Props) {
  const router = useRouter();
  const [view, setView] = useState<View>(initial.connected ? "connected" : "start");
  // Setup only: the token is kept in component state and never stored.
  const [token, setToken] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [otherKey, setOtherKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function startSetup(next: string) {
    setToken(next);
    setAdded(false);
    setLinked(false);
    setView("setup");
  }

  async function connect() {
    setBusy(true);
    setError(null);
    const result = await apiRequest<{ token: string }>("/api/health/connect", {
      method: "POST",
      body: { consent: true },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    startSetup(result.data.token);
  }

  /** A new token. The old one stops working at once. */
  async function createToken(): Promise<string | null> {
    setBusy(true);
    setError(null);
    const result = await apiRequest<{ token: string }>("/api/health/rotate", { method: "POST" });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return null;
    }
    return result.data.token;
  }

  async function reconnect() {
    const next = await createToken();
    setSheet(null);
    if (next !== null) startSetup(next);
  }

  async function createOtherKey() {
    const next = await createToken();
    if (next !== null) {
      setOtherKey(next);
      setCopied(false);
    }
  }

  function openOtherApp(app: "iphone" | "android") {
    setOtherKey(null);
    setCopied(false);
    setSheet(app);
  }

  async function copyOtherKey() {
    if (otherKey === null) return;
    try {
      await navigator.clipboard.writeText(otherKey);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the key and copy it by hand.");
    }
  }

  function connectShortcut() {
    if (token === null) return;
    window.localStorage.setItem(SHORTCUT_CONNECTED_KEY, "1");
    setLinked(true);
    window.location.href = shortcutUrl({ token });
  }

  function finishSetup() {
    setToken(null);
    setAdded(false);
    setLinked(false);
    setView("connected");
    router.refresh();
  }

  async function disconnect() {
    window.localStorage.removeItem(SHORTCUT_CONNECTED_KEY);
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/health/disconnect", { method: "POST" });
    setBusy(false);
    setSheet(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setToken(null);
    setView("start");
    router.refresh();
  }

  const errorText =
    error !== null ? (
      <p role="alert" className="px-8 pb-4 text-center text-[15px] leading-[20px] text-label">
        {error}
      </p>
    ) : null;

  if (view === "start") {
    return (
      <>
        <InsetGroup footer="This is not medical advice.">
          <Benefit icon={Moon} title="Sleep and recovery" text="Sleep, heart rate variability and resting heart rate." />
          <Benefit icon={HeartPulse} title="Only for your targets" text="Compared only with your own last 28 days." />
          <Benefit icon={Trash2} title="Yours to delete" text="Kept 60 days. Disconnect deletes it all." />
        </InsetGroup>
        {errorText}
        <BottomBar>
          <PrimaryButton onClick={connect} disabled={busy}>
            {busy ? "Connecting…" : "Connect Apple Health"}
          </PrimaryButton>
        </BottomBar>
      </>
    );
  }

  if (view === "setup") {
    return (
      <>
        <InsetGroup footer="After this, HIT gets your sleep by itself whenever you open it.">
          <div className="flex min-h-[44px] items-center gap-3 px-4 py-[11px]">
            <StepBadge number={1} done={added} />
            <div className="min-w-0 flex-1">
              <p className="text-[17px] text-label">Add the Shortcut</p>
              {SHORTCUT_LINK === "" ? <p className="text-[13px] leading-[18px] text-secondary">Link not set yet</p> : null}
            </div>
            {SHORTCUT_LINK === "" ? (
              <span aria-disabled="true" className="flex min-h-[44px] items-center text-[17px] font-semibold text-accent opacity-40">
                Add
              </span>
            ) : (
              <a
                href={SHORTCUT_LINK}
                onClick={() => setAdded(true)}
                className="flex min-h-[44px] items-center text-[17px] font-semibold text-accent active:opacity-60"
              >
                Add
              </a>
            )}
          </div>
          <div className="flex min-h-[44px] items-center gap-3 px-4 py-[11px]">
            <StepBadge number={2} done={linked} />
            <p className="min-w-0 flex-1 text-[17px] text-label">Connect it</p>
            <button
              type="button"
              onClick={connectShortcut}
              disabled={!added || linked}
              className="flex min-h-[44px] items-center text-[17px] font-semibold text-accent active:opacity-60 disabled:opacity-40"
            >
              Connect
            </button>
          </div>
        </InsetGroup>
        {errorText}
        {added && linked ? (
          <BottomBar>
            <PrimaryButton onClick={finishSetup}>Done</PrimaryButton>
          </BottomBar>
        ) : null}
      </>
    );
  }

  // Connected.
  const lastLabel = initial.lastReceivedLabel ?? "Waiting for the first night";
  return (
    <>
      <InsetGroup header="Status">
        <div className="px-4 py-[11px]">
          <div className="flex min-h-[22px] items-center justify-between gap-3 text-[17px]">
            <span className="text-label">Last data</span>
            <span className="tnum text-right text-secondary">{lastLabel}</span>
          </div>
          {initial.texts.length > 0 ? (
            <p className="tnum pt-1 text-[13px] leading-[18px] text-secondary">{initial.texts.join(" · ")}</p>
          ) : null}
        </div>
      </InsetGroup>

      <InsetGroup header="Shortcut">
        {SHORTCUT_LINK === "" ? (
          <Row label="Add the Shortcut again" value="Link not set yet" disabled />
        ) : (
          <Row label="Add the Shortcut again" href={SHORTCUT_LINK} chevron />
        )}
        <Row label="Reconnect" chevron onClick={() => setSheet("reconnect")} />
      </InsetGroup>

      <InsetGroup header="Other apps" footer="For people who don't use the Shortcut.">
        <Row label="iPhone: Life Dashboard Companion" chevron onClick={() => openOtherApp("iphone")} />
        <Row label="Android: Health Connect" chevron onClick={() => openOtherApp("android")} />
      </InsetGroup>

      {errorText}

      <div className="mx-4">
        <DestructiveButton onClick={() => setSheet("disconnect")} disabled={busy}>
          Disconnect Apple Health
        </DestructiveButton>
      </div>

      <BottomSheet
        open={sheet === "reconnect"}
        onClose={() => !busy && setSheet(null)}
        title="Reconnect the Shortcut?"
      >
        <div className="px-4">
          <p className="pb-4 text-center text-[15px] leading-[20px] text-secondary">
            This makes a new key and connects the Shortcut again.
          </p>
          <PrimaryButton onClick={reconnect} disabled={busy}>
            Reconnect
          </PrimaryButton>
          <CancelButton onClick={() => setSheet(null)} disabled={busy} />
        </div>
      </BottomSheet>

      <BottomSheet
        open={sheet === "disconnect"}
        onClose={() => !busy && setSheet(null)}
        title="Disconnect Apple Health?"
      >
        <div className="px-4">
          <p className="pb-4 text-center text-[15px] leading-[20px] text-secondary">
            This deletes your token and all Apple Health data. Your sleep ratings stay.
          </p>
          <DestructiveButton onClick={disconnect} disabled={busy}>
            Disconnect and delete
          </DestructiveButton>
          <CancelButton onClick={() => setSheet(null)} disabled={busy} />
        </div>
      </BottomSheet>

      <BottomSheet
        open={sheet === "iphone" || sheet === "android"}
        onClose={() => !busy && setSheet(null)}
        title={sheet === "android" ? "Health Connect" : "Life Dashboard Companion"}
      >
        <div className="px-4">
          <div className="flex flex-col gap-1 pb-4 text-[15px] leading-[20px] text-secondary">
            {sheet === "android" ? (
              <p>Use the free app Life Dashboard Companion (F-Droid).</p>
            ) : (
              <p>Paid app from the App Store, not made by us.</p>
            )}
            <p>Add a webhook with URL {appUrl}/api/health.</p>
            <p>Add the header Authorization: Bearer &lt;key&gt;.</p>
          </div>
          {otherKey === null ? (
            <PrimaryButton onClick={createOtherKey} disabled={busy}>
              Create key
            </PrimaryButton>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="break-all rounded-[10px] bg-app px-3 py-3 font-mono text-[13px] leading-[18px] text-label select-all">
                {otherKey}
              </div>
              <PrimaryButton onClick={copyOtherKey}>{copied ? "Copied" : "Copy"}</PrimaryButton>
              <p className="text-[13px] leading-[18px] text-secondary">
                Shown once. Creating a key reconnects nothing: tap Reconnect in Shortcut afterwards if you use the
                Shortcut.
              </p>
            </div>
          )}
        </div>
      </BottomSheet>
    </>
  );
}

function Benefit({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="flex min-h-[44px] items-start gap-3 px-4 py-[11px]">
      <Icon size={24} strokeWidth={2} className="mt-0.5 shrink-0 text-secondary" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-[22px] text-label">{title}</p>
        <p className="text-[13px] leading-[18px] text-secondary">{text}</p>
      </div>
    </div>
  );
}

function StepBadge({ number, done }: { number: number; done: boolean }) {
  if (done) {
    return (
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-white">
        <Check size={16} strokeWidth={3} aria-label="Done" />
      </span>
    );
  }
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-[15px] font-semibold text-secondary">
      {number}
    </span>
  );
}

function CancelButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-2 flex h-[50px] w-full items-center justify-center rounded-[12px] text-[17px] font-semibold text-accent active:bg-fill disabled:opacity-40"
    >
      Cancel
    </button>
  );
}

