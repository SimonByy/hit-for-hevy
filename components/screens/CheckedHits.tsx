import { Suspense } from "react";
import { TodayHits } from "@/components/screens/TodayHits";
import { loadHitsOrSets, withoutTargets } from "@/lib/hits-server";
import type { RecentWorkout } from "@/lib/rotation-server";
import type { TodayContext } from "@/lib/today-server";
import type { WeightUnit } from "@/lib/units";

type Props = { userId: string; ctx: TodayContext; date: string; title: string; unit: WeightUnit; workout: RecentWorkout };

/** A finished workout on Today or an earlier day: the sets at once, the hits when Hevy gave the history. */
export function CheckedHits(props: Props) {
  return (
    <Suspense fallback={<TodayHits title={props.title} hits={withoutTargets(props.workout)} unit={props.unit} checking />}>
      <WithHits {...props} />
    </Suspense>
  );
}

async function WithHits({ userId, ctx, date, title, unit, workout }: Props) {
  return <TodayHits title={title} hits={await loadHitsOrSets(userId, ctx, date, workout)} unit={unit} date={date} />;
}
