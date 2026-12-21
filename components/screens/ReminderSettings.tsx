"use client";

import { useEffect, useRef, useState } from "react";
import { Fold } from "@/components/ui/Fold";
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

/** What HIT sends. The same on every phone of the user that has notifications on. */
type Saved = { time: string | null; workouts: boolean };

/** Notifications: the morning reminder with its time, and a word after each workout. */
export function ReminderSettings({ initialTime, initialWorkouts }: { initialTime: string | null; initialWorkouts: boolean }) {
  const [able, setAble] = useState<Support>("checking");
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [active, setActive] = useState(initialTime !== null);
  const [workouts, setWorkouts] = useState(initialWorkouts);
  const [time, setTime] = useState(initialTime ?? DEFAULT_TIME);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const on = active && subscription !== null;
  const alertsOn = workouts && subscription !== null;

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

  const save = async (device: PushSubscription, change: Partial<Saved>) => {
    const result = await apiRequest<Saved>("/api/reminder", { method: "PUT", body: { ...change, device: deviceOf(device) } });
    if (result.ok) {
      setActive(result.data.time !== null);
      setWorkouts(result.data.workouts);
    }
    return result;
  };

  async function turnOn(change: Partial<Saved>) {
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
      const result = await save(device, change);
      if (result.ok) {
        setSubscription(device);
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage("Your phone did not allow it. Try again.");
    }
    setBusy(false);
  }

  async function turnOff(change: Partial<Saved>) {
    if (subscription === null) return;
    setBusy(true);
    setMessage(null);
    if (change.time === null ? workouts : active) {
      // The other one stays on, so this phone stays known.
      const result = await save(subscription, change);
      if (!result.ok) setMessage(result.message);
      setBusy(false);
      return;
    }
    const result = await apiRequest("/api/reminder", { method: "DELETE", body: { endpoint: subscription.endpoint } });
    if (result.ok) {
      await subscription.unsubscribe().catch(() => false);
      setSubscription(null);
      setActive(false);
      setWorkouts(false);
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
      if (subscription !== null) void save(subscription, { time: next }).then((result) => setMessage(result.ok ? null : result.message));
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
    <Fold
      title="Notifications"
      summary={[on ? time : null, alertsOn ? "After workouts" : null].filter((part) => part !== null).join(", ") || "Off"}
      footer={
        message !== null ? (
          <span role="status" className="text-label">
            {message}
          </span>
        ) : able === "home" ? (
          "Add HIT to your Home Screen and open it there to turn these on."
        ) : able === "none" ? (
          "This browser can't show notifications."
        ) : (
          "Morning: which workout is ready, only on training days. After a workout: your PRs and targets, within a few minutes of saving it in Hevy."
        )
      }
    >
      <Row
        label="Morning reminder"
        trailing={
          <Switch label="Morning reminder" checked={on} disabled={busy || able !== "ready"} onChange={(next) => void (next ? turnOn({ time }) : turnOff({ time: null }))} />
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
      <Row
        label="After a workout"
        trailing={
          <Switch
            label="After a workout"
            checked={alertsOn}
            disabled={busy || able !== "ready"}
            onChange={(next) => void (next ? turnOn({ workouts: true }) : turnOff({ workouts: false }))}
          />
        }
      />
      {on || alertsOn ? <Row label={<span className="text-accent">Send a test</span>} onClick={() => void test()} disabled={busy} /> : null}
    </Fold>
  );
}
