"use client";

import { useSyncExternalStore } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Spinner } from "@/components/ui/Spinner";
import { HANDOFF_STORAGE_KEY, newSecret, sha256Hex } from "@/lib/auth-handoff";
import { isHandoffPending, subscribeHandoff } from "@/lib/handoff-client";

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
 * The Connect button, plus the status of a login started from this device. When the login finishes
 * in another browser (Safari), HandoffClaim (in the root layout) picks up the session on any page.
 */
export function ConnectAction() {
  const pending = useSyncExternalStore(subscribeHandoff, isHandoffPending, () => false);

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
