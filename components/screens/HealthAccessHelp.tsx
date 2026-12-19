"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";

const STEPS = [
  "Open the Health app and tap your picture at the top right.",
  "Tap Apps, then Shortcuts.",
  "Turn on Sleep, Heart Rate Variability and Resting Heart Rate.",
  "Come back to HIT and tap the sync button on Today.",
];

/**
 * Help for "Shortcuts doesn't have access to your Sleep data". Only the user can give that access:
 * iOS has no way for an app or a Shortcut to turn it on.
 */
export function HealthAccessHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <InsetGroup>
        <Row label="Shortcuts can't read your sleep?" chevron onClick={() => setOpen(true)} />
      </InsetGroup>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Give Shortcuts access">
        <ol className="flex flex-col gap-3 px-4 pb-4 text-[17px] leading-[22px] text-label">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="tnum w-5 shrink-0 text-secondary">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="px-4 pb-4 text-[13px] leading-[18px] text-secondary">
          Shortcuts not in the list? Tap sync on Today and choose Allow when your iPhone asks. Your sleep also has to be
          in the Health app, from a watch, ring or sleep app.
        </p>
      </BottomSheet>
    </>
  );
}
