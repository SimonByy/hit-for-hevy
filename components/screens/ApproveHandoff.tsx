"use client";

import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

/** In the Safari window after the Hevy login: one deliberate tap hands the login to the Home Screen app. */
export function ApproveHandoff({ hash }: { hash: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function approve() {
    setState("busy");
    const res = await fetch("/api/auth/handoff/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ h: hash }),
    }).catch(() => null);
    setState(res?.ok ? "done" : "error");
  }

  if (state === "done") {
    return (
      <div className="flex flex-col items-center gap-4 pt-10 text-center">
        <CircleCheck size={56} strokeWidth={2} className="text-success" aria-hidden="true" />
        <p role="status" className="text-[17px] leading-[22px] text-label">
          You&apos;re signed in.
        </p>
        <div className="w-full pt-2">
          <PrimaryButton href="/">Open HIT</PrimaryButton>
        </div>
        <p className="text-[13px] leading-[18px] text-secondary">
          Using HIT from your Home Screen? Open it there; you&apos;re signed in.
        </p>
      </div>
    );
  }
  return (
    <>
      <p className="pb-2 text-[17px] leading-[22px] text-label">
        Tap Continue to finish signing in.
      </p>
      <p className="pb-6 text-[13px] leading-[18px] text-secondary">
        Only tap Continue if you just tapped Continue with Hevy in the HIT app on this iPhone.
      </p>
      {state === "error" ? (
        <p role="alert" className="pb-4 text-[15px] text-label">
          This sign-in has expired. Start again in the app.
        </p>
      ) : null}
      <PrimaryButton onClick={approve} disabled={state === "busy"}>
        Continue
      </PrimaryButton>
    </>
  );
}
