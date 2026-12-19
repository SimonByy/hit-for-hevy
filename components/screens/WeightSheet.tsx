"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { WeightField } from "@/components/ui/WeightField";
import { apiRequest } from "@/lib/client-api";
import { formatDay, formatKg, parseWeight } from "@/lib/progress-format";
import { reloadProgress } from "@/lib/progress-store";
import type { ProgressData } from "@/lib/workouts-server";

const RECENT = 5;

/** Log the bodyweight of a day. The same day again replaces it; a wrong entry can be deleted. */
export function WeightSheet({ open, data, onClose }: { open: boolean; data: ProgressData; onClose: () => void }) {
  const { unit } = data;
  const [date, setDate] = useState(data.today);
  const [weight, setWeight] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recent = data.bodyweight.slice(-RECENT).reverse();

  async function send(method: "PUT" | "DELETE", body: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/bodyweight", { method, body });
    if (result.ok) await reloadProgress();
    else setError(result.message);
    setBusy(false);
    return result.ok;
  }

  async function save() {
    const weightKg = parseWeight(weight, unit);
    if (weightKg === null) return setError("Enter your weight.");
    if (await send("PUT", { date, weightKg })) onClose();
  }

  return (
    <BottomSheet open={open} onClose={() => !busy && onClose()} title="Log bodyweight">
      <InsetGroup>
        <WeightField label="Weight" value={weight} onChange={setWeight} unit={unit} autoFocus />
        <label className="flex min-h-[44px] items-center justify-between gap-3 px-4 text-[17px] text-label">
          Date
          <input
            type="date"
            value={date}
            max={data.today}
            onChange={(event) => setDate(event.target.value || data.today)}
            className="tnum h-11 bg-transparent text-right text-[17px] text-label outline-none"
          />
        </label>
      </InsetGroup>
      {error !== null ? (
        <p role="alert" className="px-8 pb-4 text-center text-[15px] leading-[20px] text-label">
          {error}
        </p>
      ) : null}
      <div className="px-4 pb-6">
        <PrimaryButton onClick={() => void save()} disabled={busy}>
          Save
        </PrimaryButton>
      </div>
      {recent.length > 0 ? (
        <InsetGroup header="Recent">
          {recent.map(([day, kg]) => (
            <div key={day} className="tnum flex min-h-[44px] items-center gap-3 pl-4 text-[17px]">
              <span className="flex-1 text-label">{formatDay(day, true)}</span>
              <span className="text-secondary">
                {formatKg(kg, unit)} {unit}
              </span>
              <button
                type="button"
                onClick={() => void send("DELETE", { date: day })}
                disabled={busy}
                aria-label={`Delete ${formatDay(day, true)}`}
                className="flex h-11 w-11 items-center justify-center text-destructive active:opacity-50 disabled:opacity-40"
              >
                <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          ))}
        </InsetGroup>
      ) : null}
    </BottomSheet>
  );
}
