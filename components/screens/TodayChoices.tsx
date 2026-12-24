"use client";

import { useRouter } from "next/navigation";
import { Check, ChevronRight } from "lucide-react";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { apiRequest } from "@/lib/client-api";
import type { Layoff } from "@/lib/layoff";
import { LONG_BREAK_DAYS } from "@/lib/progression";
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

/** "How do you feel?" under the rings, folded until the arrow is tapped: the manual rating of today's date. */
export function SleepCard({ date, rating }: { date: string; rating: Rating | null }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const chosen = RATINGS.find(({ value }) => value === rating)?.label;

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
    <section className="mx-4 -mt-4 mb-6">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="feel"
        onClick={() => setOpen(!open)}
        className="flex min-h-[44px] items-center gap-1.5 px-3 text-left text-[15px] text-secondary active:opacity-60"
      >
        <ChevronRight size={18} strokeWidth={2.25} aria-hidden="true" className={`shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
        How do you feel?
        {chosen ? <span className="font-semibold text-label">{chosen}</span> : null}
      </button>
      {open ? (
      <div id="feel" className="flex flex-col gap-2 rounded-[10px] bg-group px-4 py-3">
        <SegmentedControl
          label="How do you feel?"
          options={RATINGS}
          value={rating}
          onChange={(next) => {
            if (!saving) void save(next === rating ? null : next);
          }}
        />
        <span className="text-[13px] leading-[18px] text-secondary">(This will override today&apos;s sleep score)</span>
        {error !== null ? (
          <span role="alert" className="text-[13px] leading-[18px] text-label">
            {error}
          </span>
        ) : null}
      </div>
      ) : null}
    </section>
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
  /** Why the night was rough, or null when only the break counts. */
  trigger: Trigger | null;
  /** Set when this is the first time after a break. */
  layoff: Layoff | null;
  stored: DayChoice | null;
  routineTitle: string;
  /** Added to a rest day by the user: then there is nothing to move or skip, only Undo. */
  own: boolean;
  fixedDays: boolean;
  canMove: boolean;
};

/** One calm card for a rough night on a training day, or for the first time after a break. The choice is made in a list, not with buttons. */
export function RoughNightCard({ trigger, layoff, stored, routineTitle, own, fixedDays, canMove }: RoughNightCardProps) {
  const router = useRouter();
  const [pending, setPending] = useState<"move" | "skip" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected: DayChoice = stored === null || stored === "own" ? "match" : stored;
  const moveText = `${routineTitle.trim()} goes to tomorrow. ${fixedDays ? "Your other days stay the same." : "The rest of your rotation moves along."}`;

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
      <InsetGroup
        header={layoff !== null ? "Welcome back" : "Rough night"}
        footer={[layoff !== null ? `${layoff.days} days since your last ${layoff.known ? routineTitle.trim() : "workout"}.` : null, trigger !== null ? TRIGGER_TEXT[trigger] : null].filter(Boolean).join(" ")}
      >
        <ChoiceRow
          label={layoff !== null ? "Ease back in" : "Match last time"}
          detail={layoff === null ? undefined : layoff.days >= LONG_BREAK_DAYS ? "About 20% lighter, then build up from there." : "About 10% lighter today, then back to your old weights."}
          checked={selected === "match"} onClick={() => void choose("match")} />
        {trigger !== null && canMove ? (
          <ChoiceRow
            label="Move workout"
            detail={moveText}
            checked={selected === "move"}
            onClick={() => setPending("move")}
          />
        ) : null}
        {own || trigger === null ? null : <ChoiceRow label="Skip workout" checked={selected === "skip"} onClick={() => setPending("skip")} />}
        <ChoiceRow label={layoff !== null ? "Continue as planned" : "Train as planned"} checked={selected === "train"} onClick={() => void choose("train")} />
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
              ? `${routineTitle.trim()} is skipped. ${fixedDays ? "Your other days stay the same." : "The next workout of your rotation follows."}`
              : moveText}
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

const UNDO_TEXT = {
  move: { label: "Moved", footer: "Today's workout was moved." },
  skip: { label: "Skipped", footer: "Today's workout was skipped." },
  own: { label: "Added to your rest day", footer: undefined },
} as const;

/** Undo for a Move or Skip made today, or for a workout added to a rest day. Removes today's choice and its overrides. */
export function UndoChoice({ stored }: { stored: keyof typeof UNDO_TEXT }) {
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
    <InsetGroup footer={UNDO_TEXT[stored].footer}>
      <div className="flex min-h-[44px] items-center justify-between gap-3 px-4 py-[11px]">
        <span className="text-[17px] text-label">{UNDO_TEXT[stored].label}</span>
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
