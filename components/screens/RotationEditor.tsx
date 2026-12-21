"use client";

import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/ui/BottomBar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DestructiveButton } from "@/components/ui/DestructiveButton";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { apiRequest } from "@/lib/client-api";
import { MAX_SLOTS, moveSlot, type Slot } from "@/lib/rotation";

type RotationEditorProps = {
  /** onboarding: edits stay local until Continue. plan: every change is saved at once. */
  mode: "onboarding" | "plan";
  routines: readonly { id: string; title: string }[];
  slots: readonly Slot[];
};

const REST: Slot = { routineId: null, title: "" };
const nameOf = (slot: Slot) => (slot.routineId === null ? "Rest day" : slot.title.trim());

/** The rotation as a numbered list. Tap a step to change, move or remove it. */
export function RotationEditor({ mode, routines, slots: stored }: RotationEditorProps) {
  const router = useRouter();
  const [base, setBase] = useState(stored);
  const [slots, setSlots] = useState<readonly Slot[]>(stored);
  /** "new", or the index of the step being edited. */
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New data from the server, for example after another folder was picked.
  if (stored !== base) {
    setBase(stored);
    setSlots(stored);
  }

  const put = (next: readonly Slot[]) =>
    apiRequest("/api/rotation", { method: "PUT", body: { slots: next.map((slot) => slot.routineId) } });

  async function change(next: readonly Slot[], open: number | null) {
    if (saving) return;
    const previous = slots;
    setEditing(open);
    setError(null);
    setSlots(next);
    if (mode === "onboarding") return;
    setSaving(true);
    const result = await put(next);
    setSaving(false);
    if (result.ok) {
      router.refresh();
    } else {
      setSlots(previous);
      setEditing(null);
      setError(result.message);
    }
  }

  async function onContinue() {
    setSaving(true);
    setError(null);
    const result = await put(slots);
    // Next keeps this page's state when you navigate away and come back (Activity): reset it.
    setSaving(false);
    if (result.ok) router.push("/onboarding/health");
    else setError(result.message);
  }

  function pick(slot: Slot) {
    if (editing === "new") void change([...slots, slot], null);
    else if (editing !== null) void change(slots.map((old, i) => (i === editing ? slot : old)), null);
  }

  const current = typeof editing === "number" ? (slots[editing] ?? null) : null;
  const hasWorkout = slots.some((slot) => slot.routineId !== null);

  return (
    <>
      <InsetGroup
        header="Rotation"
        footer={
          routines.length === 0
            ? "This folder has no routines. Add routines to it in Hevy, then open this page again."
            : "Repeats in this order, on any weekday. After each workout you log in Hevy, the next one follows. No regular days? Leave out the rest days, and your next workout is always ready."
        }
      >
        {slots.map((slot, i) => (
          <Row
            key={i}
            label={
              <span className="flex gap-3">
                <span className="tnum w-5 shrink-0 text-secondary">{i + 1}</span>
                <span className={`min-w-0 ${slot.routineId === null ? "text-secondary" : ""}`}>{nameOf(slot)}</span>
              </span>
            }
            chevron
            onClick={() => setEditing(i)}
          />
        ))}
        {routines.length > 0 && slots.length < MAX_SLOTS ? (
          <Row
            label={
              <span className="flex items-center gap-3 text-accent">
                <Plus size={20} strokeWidth={2} aria-hidden="true" />
                Add workout or rest day
              </span>
            }
            onClick={() => setEditing("new")}
          />
        ) : null}
      </InsetGroup>

      {error !== null ? (
        <p role="alert" className="px-8 pb-6 text-center text-[15px] leading-[20px] text-label">
          {error}
        </p>
      ) : null}

      <BottomSheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={current !== null ? `${(editing as number) + 1}. ${nameOf(current)}` : "Add to rotation"}
      >
        <InsetGroup>
          {routines.map((routine) => (
            <Row
              key={routine.id}
              label={routine.title.trim()}
              checked={current?.routineId === routine.id}
              disabled={saving}
              onClick={() => pick({ routineId: routine.id, title: routine.title })}
            />
          ))}
          <Row
            label="Rest day"
            checked={current !== null && current.routineId === null}
            disabled={saving}
            onClick={() => pick(REST)}
          />
        </InsetGroup>
        {typeof editing === "number" ? (
          <>
            <div className="mx-4 mb-6 flex gap-3">
              {([-1, 1] as const).map((by) => {
                const to = editing + by;
                const Icon = by < 0 ? ChevronUp : ChevronDown;
                return (
                  <button
                    key={by}
                    type="button"
                    disabled={saving || to < 0 || to >= slots.length}
                    onClick={() => void change(moveSlot(slots, editing, by), to)}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[10px] bg-group text-[17px] text-accent active:opacity-60 disabled:opacity-40"
                  >
                    <Icon size={20} strokeWidth={2} aria-hidden="true" />
                    {by < 0 ? "Earlier" : "Later"}
                  </button>
                );
              })}
            </div>
            <div className="px-4">
              <DestructiveButton disabled={saving} onClick={() => void change(slots.filter((_, i) => i !== editing), null)}>
                Remove from rotation
              </DestructiveButton>
            </div>
          </>
        ) : null}
      </BottomSheet>

      {mode === "onboarding" ? (
        <BottomBar>
          <PrimaryButton onClick={() => void onContinue()} disabled={!hasWorkout || saving}>
            Continue
          </PrimaryButton>
        </BottomBar>
      ) : null}
    </>
  );
}
