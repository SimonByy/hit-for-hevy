"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Spinner } from "@/components/ui/Spinner";
import { apiRequest } from "@/lib/client-api";
import { HANDOFF_STORAGE_KEY, HANDOFF_TTL_MS, isFresh, newSecret, sha256Hex } from "@/lib/auth-handoff";

const POLL_MS = 2000;
const CHANGE_EVENT = "hit-handoff-change";

type StoredHandoff = { secret: string; createdAt: number };

function readStoredHandoff(): StoredHandoff | null {
  try {
    const raw = window.localStorage.getItem(HANDOFF_STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null) {
      const { secret, createdAt } = value as Record<string, unknown>;
      if (typeof secret === "string" && typeof createdAt === "number") {
        return { secret, createdAt };
      }
    }
  } catch {
    // Unreadable storage counts as no pending login.
  }
  return null;
}

/** True while a login started from this device is younger than the handoff ttl. */
function isPending(): boolean {
  const stored = readStoredHandoff();
  return stored !== null && isFresh(stored.createdAt, HANDOFF_TTL_MS, Date.now());
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

function notifyChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Starts the Hevy login. The secret stays on this device; only its hash goes to the server, in
 * the link. Falls back to a plain login when the browser cannot hash (no secure context).
 */
async function startLogin() {
  let target = "/api/auth/login";
  try {
    const secret = newSecret();
    const hash = await sha256Hex(secret);
    window.localStorage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify({ secret, createdAt: Date.now() }));
    target = `/api/auth/login?h=${hash}`;
  } catch {
    // Keep the plain login.
  }
  // A full page load: the login route redirects to Hevy.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = target;
}

/**
 * The Connect button, plus the status of a login started from this device. When the login
 * finished in another browser (Safari), this page polls for the session and then continues.
 */
export function ConnectAction() {
  const pending = useSyncExternalStore(subscribe, isPending, () => false);

  useEffect(() => {
    const stored = readStoredHandoff();
    if (stored === null) {
      return;
    }
    if (!isFresh(stored.createdAt, HANDOFF_TTL_MS, Date.now())) {
      window.localStorage.removeItem(HANDOFF_STORAGE_KEY);
      return;
    }
    const secret = stored.secret;
    const deadline = stored.createdAt + HANDOFF_TTL_MS;

    let finished = false;
    let inFlight = false;

    function finish() {
      finished = true;
      window.clearInterval(timer);
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      notifyChange();
    }

    async function check() {
      if (finished || inFlight || document.visibilityState === "hidden") {
        return;
      }
      if (Date.now() >= deadline) {
        finish();
        return;
      }
      inFlight = true;
      const result = await apiRequest<{ ok: boolean }>("/api/auth/handoff", {
        method: "POST",
        body: { secret },
      });
      inFlight = false;
      if (finished) {
        return;
      }
      if (result.ok) {
        window.localStorage.removeItem(HANDOFF_STORAGE_KEY);
        finish();
        window.location.replace("/");
      }
    }

    const timer = window.setInterval(check, POLL_MS);
    const timeout = window.setTimeout(finish, deadline - Date.now());
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    void check();

    return () => {
      if (!finished) {
        finish();
      }
    };
  }, []);

  return (
    <>
      {pending ? (
        <>
          <InsetGroup>
            <div className="flex min-h-[44px] items-center gap-3 px-4 py-[11px] text-[17px] leading-[22px] text-label">
              <Spinner />
              <span>Finish signing in at Hevy, then come back to HIT.</span>
            </div>
          </InsetGroup>
          <div className="-mt-3 mb-6 flex justify-center">
            <button
              type="button"
              onClick={startLogin}
              className="flex min-h-[44px] items-center px-4 text-[17px] text-accent active:opacity-60"
            >
              Start again
            </button>
          </div>
        </>
      ) : null}

      <BottomBar>
        <PrimaryButton onClick={startLogin}>Continue with Hevy</PrimaryButton>
      </BottomBar>
    </>
  );
}
