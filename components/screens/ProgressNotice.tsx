"use client";

import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";
import { refreshProgress, type ProgressState } from "@/lib/progress-store";

/** Above Progress and Goals: workouts still loading, or loading failed. `first` = nothing to show yet. */
export function ProgressNotice({ importing, error, first = false }: Pick<ProgressState, "importing" | "error"> & { first?: boolean }) {
  if (error !== null) {
    const ended = error.code === "hevy_disconnected";
    return (
      <div className="-mx-4">
        <InsetGroup>
          <Row label={error.message} />
          {ended ? null : <Row label={<span className="text-accent">Try again</span>} onClick={() => void refreshProgress(true)} />}
        </InsetGroup>
        {ended ? (
          <div className="mx-4 pb-6">
            <PrimaryButton href="/connect">Sign in with Hevy</PrimaryButton>
          </div>
        ) : null}
      </div>
    );
  }
  if (importing === null && !first) return null;
  return (
    <div role="status" className="flex min-h-[44px] items-center gap-3 pb-3 text-[15px] leading-[20px] text-secondary">
      <Spinner />
      <span className="tnum">
        {importing === null ? "Loading…" : `Loading your workouts from Hevy, ${Math.round(importing * 100)}%. This happens once.`}
      </span>
    </div>
  );
}
