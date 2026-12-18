"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { apiRequest } from "@/lib/client-api";
import type { Rating } from "@/lib/recovery";
import type { DayChoice } from "@/lib/today";

const RATINGS = [
  { value: "poor", label: "Tired" },
  { value: "okay", label: "Okay" },
  { value: "good", label: "Good" },
] as const satisfies readonly { value: Rating; label: string }[];

const TRIGGER_TEXT = {
  rated_poor: "You said you feel tired.",
  under_5h: "Under 5 hours of sleep.",
  two_bad_nights: "Two poor nights in a row.",
} as const;

type Trigger = keyof typeof TRIGGER_TEXT;

/** "How do you feel?": the manual rating of today's date, plus the Apple Health values that exist for it. */
export function SleepCard({ date, rating, healthTexts }: { date: string; rating: Rating | null; healthTexts: string[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: Rating | null) {
    setSaving(true);
    setError(null);
    const result = await apiRequest("/api/sleep", { method: "PUT", body: { date, rating: next } });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <InsetGroup footer="Optional. It overrides Apple Health for today.">
      <div className="flex flex-col gap-2 px-4 py-3">
        <span className="text-[17px] text-label">How do you feel?</span>
        <SegmentedControl
          label="How do you feel?"
          options={RATINGS}
          value={rating}
          onChange={(next) => {
            if (!saving) void save(next === rating ? null : next);
          }}
        />
        {healthTexts.length > 0 ? (
          <span className="tnum text-[13px] leading-[18px] text-secondary">{healthTexts.join(" · ")}</span>
        ) : null}
        {error !== null ? (
          <span role="alert" className="text-[13px] leading-[18px] text-label">
            {error}
          </span>
        ) : null}
      </div>
    </InsetGroup>
  );
}

type ChoiceRowProps = {
  label: string;
  detail?: string;
  checked: boolean;
  disabled?: boolean;
  onClick: () => void;
};

function ChoiceRow({ label, detail, checked, disabled = false, onClick }: ChoiceRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={checked}
      className="flex min-h-[44px] w-full items-center gap-3 px-4 py-[11px] text-left active:bg-fill disabled:opacity-40"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] text-label">{label}</span>
        {detail ? <span className="block text-[13px] leading-[18px] text-secondary">{detail}</span> : null}
      </span>
      {checked ? <Check size={20} strokeWidth={2} className="shrink-0 text-accent" aria-hidden="true" /> : null}
    </button>
  );
}

type RoughNightCardProps = {
  trigger: Trigger;
  stored: DayChoice | null;
  /** The Move summary, or null when there is no rest day to move into. */
  moveSummary: string | null;
  routineTitle: string;
};

/** One calm card for a rough night on a training day. The choice is made in a list, not with buttons. */
export function RoughNightCard({ trigger, stored, moveSummary, routineTitle }: RoughNightCardProps) {
  const router = useRouter();
  const [pending, setPending] = useState<"move" | "skip" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected: DayChoice = stored ?? "match";

  async function choose(choice: DayChoice) {
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/day-choice", { method: "POST", body: { choice } });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      setPending(null);
      return;
    }
    setPending(null);
    router.refresh();
  }

  return (
    <>
      <InsetGroup header="Rough night" footer={TRIGGER_TEXT[trigger]}>
        <ChoiceRow label="Match last time" checked={selected === "match"} onClick={() => void choose("match")} />
        <ChoiceRow
          label="Move workout"
          detail={moveSummary ?? "No rest day this week to move into."}
          checked={selected === "move"}
          disabled={moveSummary === null}
          onClick={() => setPending("move")}
        />
        <ChoiceRow label="Skip workout" checked={selected === "skip"} onClick={() => setPending("skip")} />
        <ChoiceRow label="Train as planned" checked={selected === "train"} onClick={() => void choose("train")} />
        {error !== null ? (
          <p role="alert" className="px-4 py-3 text-[15px] leading-[20px] text-label">
            {error}
          </p>
        ) : null}
      </InsetGroup>

      <BottomSheet
        open={pending !== null}
        onClose={() => !busy && setPending(null)}
        title={pending === "skip" ? "Skip workout?" : "Move workout?"}
      >
        <div className="px-4">
          <p className="pb-4 text-center text-[15px] leading-[20px] text-secondary">
            {pending === "skip"
              ? `${routineTitle} is skipped today. The rest of your week stays the same.`
              : (moveSummary ?? "")}
          </p>
          <PrimaryButton onClick={() => pending && void choose(pending)} disabled={busy}>
            {pending === "skip" ? "Skip workout" : "Move workout"}
          </PrimaryButton>
          <button
            type="button"
            onClick={() => setPending(null)}
            disabled={busy}
            className="mt-2 flex h-[50px] w-full items-center justify-center rounded-[12px] text-[17px] font-semibold text-accent active:bg-fill disabled:opacity-40"
          >
            Cancel
          </button>
        </div>
      </BottomSheet>
    </>
  );
}

/** Undo for a Move or Skip made today. Removes today's choice and its overrides. */
export function UndoChoice({ stored }: { stored: "move" | "skip" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function undo() {
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/day-choice/undo", { method: "POST" });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <InsetGroup footer={stored === "move" ? "Today's workout was moved." : "Today's workout was skipped."}>
      <div className="flex min-h-[44px] items-center justify-between gap-3 px-4 py-[11px]">
        <span className="text-[17px] text-label">{stored === "move" ? "Moved" : "Skipped"}</span>
        <button
          type="button"
          onClick={undo}
          disabled={busy}
          className="flex min-h-[44px] items-center px-2 text-[17px] font-semibold text-accent disabled:opacity-40"
        >
          Undo
        </button>
      </div>
      {error !== null ? (
        <p role="alert" className="px-4 pb-3 text-[15px] leading-[20px] text-label">
          {error}
        </p>
      ) : null}
    </InsetGroup>
  );
}
