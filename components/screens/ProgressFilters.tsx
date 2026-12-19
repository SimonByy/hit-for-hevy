"use client";

import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Chip, ChipRow } from "@/components/ui/ChipRow";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
import { SearchField } from "@/components/ui/SearchField";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { METRIC_LABEL } from "@/lib/progress-format";
import { DEFAULT_FILTERS, search, VIEWS, type FilterChange, type Filters, type View } from "@/lib/progress-filters";
import { updateFilters } from "@/lib/progress-store";
import { MUSCLES, type ExerciseCount, type Metric } from "@/lib/stats";

const VIEW_LABEL: Record<View, string> = {
  overall: "Overall",
  muscle: "Muscle group",
  exercise: "Exercise",
  bodyweight: "Bodyweight",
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

/** The chosen filters (muscle group, exercise, period), each removable, with Reset. */
export function ActiveFilters({ filters, exerciseTitle }: { filters: Filters; exerciseTitle: string | null }) {
  const active: { key: string; label: string; remove: FilterChange }[] = [];
  if (filters.view === "muscle" || filters.view === "exercise") {
    for (const muscle of filters.muscles) active.push({ key: muscle, label: muscle, remove: { type: "muscle", muscle } });
  }
  if (filters.view === "exercise" && exerciseTitle !== null) {
    active.push({ key: "exercise", label: exerciseTitle, remove: { type: "exercise", id: null } });
  }
  if (filters.period !== DEFAULT_FILTERS.period) {
    active.push({ key: "period", label: filters.period, remove: { type: "period", period: DEFAULT_FILTERS.period } });
  }
  if (active.length === 0) return null;
  return (
    <ChipRow label="Active filters">
      {active.map(({ key, label, remove }) => (
        <button
          key={key}
          type="button"
          onClick={() => updateFilters(remove)}
          aria-label={`Remove ${label}`}
          className="flex h-11 shrink-0 items-center active:opacity-60"
        >
          <span className="flex h-8 max-w-[60vw] items-center gap-1 rounded-full bg-group pr-2.5 pl-3.5 text-[15px] text-label">
            <span className="truncate">{label}</span>
            <X size={14} strokeWidth={2.5} className="shrink-0 text-secondary" aria-hidden="true" />
          </span>
        </button>
      ))}
      <button
        type="button"
        onClick={() => updateFilters({ type: "reset" })}
        className="flex h-11 shrink-0 items-center px-2 text-[15px] text-accent active:opacity-60"
      >
        Reset
      </button>
    </ChipRow>
  );
}

/** One layer of the filter card: a small label with its choices below. The card draws the dividers. */
function Layer({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pt-2.5 pb-1.5">
      <p className="px-4 text-[13px] leading-[18px] text-secondary" aria-hidden="true">
        {label}
      </p>
      {children}
    </div>
  );
}

/** Short enough for four segments on a small phone. */
const METRIC_SEGMENT: Record<Metric, string> = { ...METRIC_LABEL, heaviest: "Heaviest" };

/** The layers: view, then muscle group, then the exercises inside it, then the metric. A layer only shows when it applies. */
export function FilterLayers({
  filters,
  exercises,
  shownExercise,
  metrics,
  metric,
}: {
  filters: Filters;
  exercises: readonly ExerciseCount[];
  shownExercise: string | null;
  metrics: readonly Metric[];
  metric: Metric;
}) {
  const trained = MUSCLES.filter((muscle) => exercises.some((exercise) => exercise.muscle === muscle));
  const inside = exercises.filter((exercise) => filters.muscles.length === 0 || filters.muscles.includes(exercise.muscle));
  return (
    <div className="inset-group mt-2 mb-2 overflow-hidden rounded-[10px] bg-group">
      <Layer label="View">
        <ChipRow label="View" inset>
          {VIEWS.map((view) => (
            <Chip key={view} selected={filters.view === view} onClick={() => updateFilters({ type: "view", view })}>
              {VIEW_LABEL[view]}
            </Chip>
          ))}
        </ChipRow>
      </Layer>
      {filters.view === "muscle" || filters.view === "exercise" ? (
        <Layer label="Muscle group">
          <ChipRow label="Muscle group" inset>
            {trained.map((muscle) => (
              <Chip key={muscle} selected={filters.muscles.includes(muscle)} onClick={() => updateFilters({ type: "muscle", muscle })}>
                {muscle}
              </Chip>
            ))}
          </ChipRow>
        </Layer>
      ) : null}
      {filters.view === "exercise" ? (
        <Layer label="Exercise">
          <ChipRow label="Exercise" inset>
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
        </Layer>
      ) : null}
      {metrics.length > 1 ? (
        <Layer label="Metric">
          <div className="px-4 pt-1.5 pb-2">
            <SegmentedControl
              label="Metric"
              options={metrics.map((value) => ({ value, label: METRIC_SEGMENT[value] }))}
              value={metric}
              onChange={(next) => updateFilters({ type: "metric", metric: next })}
            />
          </div>
        </Layer>
      ) : null}
    </div>
  );
}
