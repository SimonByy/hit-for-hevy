"use client";

import { useEffect } from "react";
import { apiRequest } from "@/lib/client-api";
import { HANDOFF_STORAGE_KEY, HANDOFF_TTL_MS, isFresh } from "@/lib/auth-handoff";
import { notifyHandoffChange, readStoredHandoff } from "@/lib/handoff-client";

const POLL_MS = 2000;

/**
 * Finishes a login that was approved in another browser (Safari) for this one (the Home Screen app).
 * Runs on every page, so it also works when the app was closed and opens on the welcome screen.
 * Only acts while this device holds a fresh one-time secret; then it asks for the session every
 * 2 seconds while the page is visible, and continues to the app once the server hands it over.
 */
export function HandoffClaim() {
  useEffect(() => {
    const stored = readStoredHandoff();
    if (stored === null) {
      return;
    }
    if (!isFresh(stored.createdAt, HANDOFF_TTL_MS, Date.now())) {
      window.localStorage.removeItem(HANDOFF_STORAGE_KEY);
      notifyHandoffChange();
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
      notifyHandoffChange();
    }

    async function check() {
      if (finished || inFlight || document.visibilityState === "hidden") {
        return;
      }
      if (Date.now() >= deadline) {
        window.localStorage.removeItem(HANDOFF_STORAGE_KEY);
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
    const timeout = window.setTimeout(check, deadline - Date.now());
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

  return null;
}
