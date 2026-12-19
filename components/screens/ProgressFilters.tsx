"use client";

import { Search, X } from "lucide-react";
import { useState } from "react";
import { Chip, ChipRow } from "@/components/ui/ChipRow";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";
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
      <div className="flex h-11 items-center gap-2 rounded-[10px] bg-group px-3">
        <Search size={18} strokeWidth={2} className="shrink-0 text-secondary" aria-hidden="true" />
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Exercise or muscle group"
          aria-label="Search exercise or muscle group"
          autoComplete="off"
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-label outline-none placeholder:text-secondary [&::-webkit-search-cancel-button]:hidden"
        />
        {text !== "" ? (
          <button
            type="button"
            onClick={() => setText("")}
            aria-label="Clear search"
            className="-mr-3 flex h-11 w-11 items-center justify-center text-secondary"
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </div>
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

/** The chosen filters, each removable, with Reset. Only there when something differs from the start. */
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
  if (filters.metric !== DEFAULT_FILTERS.metric && filters.view !== "bodyweight") {
    active.push({
      key: "metric",
      label: METRIC_LABEL[filters.metric],
      remove: { type: "metric", metric: DEFAULT_FILTERS.metric },
    });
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
          <span className="flex h-8 max-w-[60vw] items-center gap-1 rounded-full bg-fill pr-2 pl-3 text-[15px] text-label">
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

/** The layers: view, then muscle group, then the exercises inside it. A row only shows when it applies. */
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
  return (
    <>
      <ChipRow label="View">
        {VIEWS.map((view) => (
          <Chip key={view} selected={filters.view === view} onClick={() => updateFilters({ type: "view", view })}>
            {VIEW_LABEL[view]}
          </Chip>
        ))}
      </ChipRow>
      {filters.view === "muscle" || filters.view === "exercise" ? (
        <ChipRow label="Muscle group">
          {trained.map((muscle) => (
            <Chip
              key={muscle}
              selected={filters.muscles.includes(muscle)}
              onClick={() => updateFilters({ type: "muscle", muscle })}
            >
              {muscle}
            </Chip>
          ))}
        </ChipRow>
      ) : null}
      {filters.view === "exercise" ? (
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
      ) : null}
    </>
  );
}

export function MetricRow({ metrics, shown }: { metrics: readonly Metric[]; shown: Metric }) {
  if (metrics.length < 2) return null;
  return (
    <ChipRow label="Metric">
      {metrics.map((metric) => (
        <Chip key={metric} selected={metric === shown} onClick={() => updateFilters({ type: "metric", metric })}>
          {METRIC_LABEL[metric]}
        </Chip>
      ))}
    </ChipRow>
  );
}
