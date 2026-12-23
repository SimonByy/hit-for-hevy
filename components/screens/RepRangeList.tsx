"use client";

import { useState } from "react";
import { RepRangeGroup, rangeText, useRepRanges } from "@/components/screens/RepRange";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import type { RepRangeExercise } from "@/lib/rep-ranges-server";

/** Every exercise of the user's routines with its rep range. Tap one to give it its own. */
export function RepRangeList({ exercises }: { exercises: RepRangeExercise[] }) {
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const ranges = useRepRanges(({ message }) => setError(message));

  const shown = exercises.map((exercise) => ({ ...exercise, custom: ranges.customOf(exercise.templateId, exercise.custom) }));
  const open = shown.find(({ templateId }) => templateId === openId) ?? null;
  const custom = shown.filter((exercise) => exercise.custom !== null);
  const others = shown.filter((exercise) => exercise.custom === null);

  const row = (exercise: RepRangeExercise) => (
    <Row
      key={exercise.templateId}
      label={exercise.title}
      value={rangeText(exercise.custom ?? exercise.fallback)}
      chevron
      onClick={() => setOpenId(exercise.templateId)}
    />
  );

  return (
    <>
      {error !== null ? (
        <InsetGroup>
          <Row label={error} />
        </InsetGroup>
      ) : null}
      {custom.length > 0 ? <InsetGroup header="Custom">{custom.map(row)}</InsetGroup> : null}
      {others.length > 0 ? (
        <InsetGroup
          header={custom.length > 0 ? "Other exercises" : "Exercises"}
          footer="These use the rep range of your routine in Hevy, or your default. Tap an exercise to give it its own."
        >
          {others.map(row)}
        </InsetGroup>
      ) : null}
      {shown.length === 0 ? (
        <InsetGroup>
          <Row label="No exercises with reps in your routine folder yet." />
        </InsetGroup>
      ) : null}

      <BottomSheet open={open !== null} onClose={() => setOpenId(null)} title={open?.title ?? ""}>
        {open !== null ? (
          <>
            <p className="px-4 pb-4 text-[15px] leading-[20px] text-secondary">
              Once you reach the top of the range, HIT adds weight and goes back to the bottom. Without weight it is always one more rep.
            </p>
            <RepRangeGroup custom={open.custom} fallback={open.fallback} onChange={(range) => ranges.change(open.templateId, range)} />
          </>
        ) : null}
      </BottomSheet>
    </>
  );
}
