"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { Stepper } from "@/components/ui/Stepper";
import { apiRequest } from "@/lib/client-api";
import type { RepRange } from "@/lib/progression";

const DEBOUNCE_MS = 400;
const MAX_REPS = 100;

export const rangeText = ({ min, max }: RepRange) => (min === max ? String(min) : `${min}–${max}`);

/**
 * Custom rep ranges on a screen. What the user picks shows at once; it is saved after a short pause, so a run
 * of taps makes one request, and one after the other, so the last one wins.
 */
export function useRepRanges(onError: (error: { code: string; message: string }) => void) {
  const router = useRouter();
  const [picked, setPicked] = useState<Record<string, RepRange | null>>({});
  const waiting = useRef(new Map<string, RepRange | null>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ router, onError });

  useEffect(() => {
    latest.current = { router, onError };
  });

  function flush() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const batch = [...waiting.current];
    waiting.current.clear();
    if (batch.length === 0) return;
    queue.current = queue.current.then(async () => {
      for (const [exerciseTemplateId, range] of batch) {
        const result = await apiRequest("/api/exercise-reps", { method: "PUT", body: { exerciseTemplateId, range } });
        if (result.ok) continue;
        latest.current.onError({ code: result.code, message: result.message });
        // Not saved: back to what is, unless the user picked something else meanwhile.
        setPicked((previous) => {
          if (previous[exerciseTemplateId] !== range) return previous;
          const rest = { ...previous };
          delete rest[exerciseTemplateId];
          return rest;
        });
      }
      latest.current.router.refresh();
    });
  }

  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  // Leaving the screen saves what is still waiting.
  useEffect(() => () => flushRef.current(), []);

  return {
    /** The custom range of an exercise as it is on screen now. */
    customOf: (templateId: string, saved: RepRange | null) => (templateId in picked ? (picked[templateId] ?? null) : saved),
    change(templateId: string, range: RepRange | null) {
      setPicked((previous) => ({ ...previous, [templateId]: range }));
      waiting.current.set(templateId, range);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(flush, DEBOUNCE_MS);
    },
  };
}

/** From, to, and back to the range that applies without a custom one. */
export function RepRangeGroup({
  custom,
  fallback,
  onChange,
}: {
  custom: RepRange | null;
  fallback: RepRange;
  onChange: (range: RepRange | null) => void;
}) {
  const range = custom ?? fallback;
  return (
    <InsetGroup header="Rep range">
      <Row
        label="From"
        trailing={
          <Stepper label="reps from" inputLabel="Reps from" value={range.min} min={1} max={range.max} onChange={(min) => onChange({ ...range, min })} />
        }
      />
      <Row
        label="To"
        trailing={
          <Stepper label="reps to" inputLabel="Reps to" value={range.max} min={range.min} max={MAX_REPS} onChange={(max) => onChange({ ...range, max })} />
        }
      />
      {custom !== null ? (
        <Row label={<span className="text-accent">{`Use default (${rangeText(fallback)})`}</span>} onClick={() => onChange(null)} />
      ) : null}
    </InsetGroup>
  );
}
