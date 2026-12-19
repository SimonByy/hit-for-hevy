"use client";

import { useEffect, useRef, useState } from "react";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { Switch } from "@/components/ui/Switch";
import { apiRequest } from "@/lib/client-api";

const DEFAULT_TIME = "07:30";
const SAVE_DELAY_MS = 800;

/** What this device can do. "home" = an iPhone where HIT runs in Safari: it only allows this from the Home Screen. */
type Support = "checking" | "ready" | "home" | "none";

function support(): Support {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "ready";
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "home" : "none";
}

/** The public key in the form the browser wants it. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const text = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

function deviceOf(subscription: PushSubscription) {
  const { keys } = subscription.toJSON();
  return { endpoint: subscription.endpoint, p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" };
}

/** Morning reminder: on or off for this device, and the time. */
export function ReminderSettings({ initialTime }: { initialTime: string | null }) {
  const [able, setAble] = useState<Support>("checking");
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [active, setActive] = useState(initialTime !== null);
  const [time, setTime] = useState(initialTime ?? DEFAULT_TIME);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const on = active && subscription !== null;

  useEffect(() => {
    let left = false;
    void (async () => {
      const can = support();
      const registration = can === "ready" ? await navigator.serviceWorker.getRegistration("/sw.js") : undefined;
      const existing = (await registration?.pushManager.getSubscription()) ?? null;
      if (left) return;
      setSubscription(existing);
      setAble(can);
    })();
    return () => {
      left = true;
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  const save = (device: PushSubscription, at: string) => apiRequest("/api/reminder", { method: "PUT", body: { time: at, device: deviceOf(device) } });

  async function turnOn() {
    setMessage(null);
    // First, right after the tap: phones only ask for permission then.
    const permission = await Notification.requestPermission().catch(() => "default");
    if (permission !== "granted") {
      setMessage("Notifications are off for HIT. Allow them in the settings of your phone, then try again.");
      return;
    }
    setBusy(true);
    try {
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const device = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_KEY ?? ""),
      });
      const result = await save(device, time);
      if (result.ok) {
        setSubscription(device);
        setActive(true);
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage("Your phone did not allow it. Try again.");
    }
    setBusy(false);
  }

  async function turnOff() {
    if (subscription === null) return;
    setBusy(true);
    setMessage(null);
    const result = await apiRequest("/api/reminder", { method: "DELETE", body: { endpoint: subscription.endpoint } });
    if (result.ok) {
      await subscription.unsubscribe().catch(() => false);
      setSubscription(null);
    } else {
      setMessage(result.message);
    }
    setBusy(false);
  }

  function changeTime(next: string) {
    if (next === "") return;
    setTime(next);
    setMessage(null);
    if (timer.current !== null) clearTimeout(timer.current);
    // The wheel passes many times on its way.
    timer.current = setTimeout(() => {
      if (subscription !== null) void save(subscription, next).then((result) => setMessage(result.ok ? null : result.message));
    }, SAVE_DELAY_MS);
  }

  async function test() {
    if (subscription === null) return;
    setBusy(true);
    const result = await apiRequest("/api/reminder", { method: "POST", body: { endpoint: subscription.endpoint } });
    setMessage(result.ok ? "Sent. It shows up in a few seconds." : result.message);
    setBusy(false);
  }

  return (
    <InsetGroup
      header="Morning reminder"
      footer={
        message !== null ? (
          <span role="status" className="text-label">
            {message}
          </span>
        ) : able === "home" ? (
          "Add HIT to your Home Screen and open it there to turn this on."
        ) : able === "none" ? (
          "This browser can't show notifications."
        ) : (
          "Tells you which workout is ready. Only on training days, never on a rest day."
        )
      }
    >
      <Row
        label="Remind me"
        trailing={
          <Switch label="Morning reminder" checked={on} disabled={busy || able !== "ready"} onChange={(next) => void (next ? turnOn() : turnOff())} />
        }
      />
      {on ? (
        <label className="flex min-h-[44px] items-center justify-between gap-3 px-4 text-[17px] text-label">
          Time
          <input
            type="time"
            value={time}
            onChange={(event) => changeTime(event.target.value)}
            className="tnum h-11 bg-transparent text-right text-[17px] text-label outline-none"
          />
        </label>
      ) : null}
      {on ? <Row label={<span className="text-accent">Send a test</span>} onClick={() => void test()} disabled={busy} /> : null}
    </InsetGroup>
  );
}
