"use client";

import { useState } from "react";
import { Chip, ChipRow } from "@/components/ui/ChipRow";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { PERIOD_OPTIONS } from "@/components/screens/LiftStrength";
import { SearchField } from "@/components/ui/SearchField";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { search, VIEWS, type FilterChange, type Filters, type View } from "@/lib/progress-filters";
import { updateFilters } from "@/lib/progress-store";
import { MUSCLE_COLOR, MUSCLES, type ExerciseCount, type Period } from "@/lib/stats";

const VIEW_LABEL: Record<View, string> = {
  overall: "Overall",
  muscle: "Muscles",
  exercise: "Exercise",
  bodyweight: "Body",
};

/** Search for an exercise or muscle group. One tap on a result sets all filters for it. */
export function ProgressSearch({ exercises }: { exercises: readonly ExerciseCount[] }) {
  const [text, setText] = useState("");
  const hits = search(text, exercises);

  function choose(change: FilterChange) {
    updateFilters(change);
    setText("");
    // Closes the keyboard, so the chart is in view right away.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  return (
    <div className="mb-1">
      <SearchField value={text} onChange={setText} placeholder="Exercise or muscle group" label="Search exercise or muscle group" />
      {text.trim() !== "" ? (
        <div className="-mx-4 pt-2">
          <InsetGroup>
            {hits.length === 0 ? <Row label="Nothing found in your workouts." /> : null}
            {hits.map((hit) =>
              hit.kind === "muscle" ? (
                <Row
                  key={hit.muscle}
                  label={hit.muscle}
                  value="Muscle group"
                  onClick={() => choose({ type: "onlyMuscle", muscle: hit.muscle })}
                />
              ) : (
                <Row
                  key={hit.exercise.id}
                  label={hit.exercise.title}
                  value={hit.exercise.muscle}
                  onClick={() => choose({ type: "exercise", id: hit.exercise.id })}
                />
              ),
            )}
          </InsetGroup>
        </div>
      ) : null}
    </div>
  );
}

/** Overall, Muscles, Exercise or Body. */
export function ViewTabs({ view: shown }: { view: View }) {
  return (
    <div role="group" aria-label="View" className="flex border-b border-separator pt-1">
      {VIEWS.map((view) => {
        const selected = shown === view;
        return (
          <button
            key={view}
            type="button"
            aria-pressed={selected}
            onClick={() => updateFilters({ type: "view", view })}
            className={`-mb-px flex h-11 flex-1 items-center justify-center border-b-[3px] text-[15px] active:opacity-60 ${selected ? "border-accent font-semibold text-label" : "border-transparent text-secondary"}`}
          >
            {VIEW_LABEL[view]}
          </button>
        );
      })}
    </div>
  );
}

/** The period of everything on the page. Stays below the navigation bar while the rest scrolls. */
export function PeriodBar({ period }: { period: Period }) {
  return (
    <div className="sticky top-[calc(env(safe-area-inset-top)+44px)] z-20 -mx-4 bg-app px-4 py-2.5 glass:top-[calc(env(safe-area-inset-top)+56px)]">
      <div className="glassy glass:rounded-full glass:p-1.5">
      <SegmentedControl label="Period" options={PERIOD_OPTIONS} value={period} onChange={(next) => updateFilters({ type: "period", period: next })} />
      </div>
    </div>
  );
}

/** The muscle groups and the exercises inside them, when the tab needs them. Tap a group again to let it go. */
export function FilterLayers({
  filters,
  exercises,
  shownExercise,
}: {
  filters: Filters;
  exercises: readonly ExerciseCount[];
  shownExercise: string | null;
}) {
  const trained = MUSCLES.filter((muscle) => exercises.some((exercise) => exercise.muscle === muscle));
  const inside = exercises.filter((exercise) => filters.muscles.length === 0 || filters.muscles.includes(exercise.muscle));
  if (filters.view !== "muscle" && filters.view !== "exercise") return null;
  return (
    <div className="pb-1">
      <ChipRow label="Muscle group">
        {trained.map((muscle) => (
          <Chip
            key={muscle}
            color={MUSCLE_COLOR[muscle]}
            selected={filters.muscles.includes(muscle)}
            onClick={() => updateFilters({ type: "muscle", muscle })}
          >
            {muscle}
          </Chip>
        ))}
      </ChipRow>
      {filters.view === "exercise" ? (
        <div className="mt-1 border-t border-separator pt-1">
          <ChipRow label="Exercise">
            {inside.map((exercise) => (
              <Chip
                key={exercise.id}
                selected={shownExercise === exercise.id}
                onClick={() => updateFilters({ type: "exercise", id: exercise.id })}
              >
                {exercise.title}
              </Chip>
            ))}
          </ChipRow>
        </div>
      ) : null}
    </div>
  );
}
