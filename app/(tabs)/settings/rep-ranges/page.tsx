import { Suspense } from "react";
import { RepRangeList } from "@/components/screens/RepRangeList";
import { BackLink } from "@/components/ui/BackLink";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { RetryRow } from "@/components/ui/RetryRow";
import { Row } from "@/components/ui/Row";
import { loadRepRangeExercises } from "@/lib/rep-ranges-server";
import { requireOnboardedViewer } from "@/lib/viewer-server";

const BACK = <BackLink href="/settings" label="Settings" />;

export default function RepRangesPage() {
  return (
    <Suspense fallback={<LargeTitlePage title="Rep ranges" left={BACK} />}>
      <RepRangesScreen />
    </Suspense>
  );
}

async function RepRangesScreen() {
  const { userId, settings } = await requireOnboardedViewer();
  const exercises = await loadRepRangeExercises(userId, settings.folder_id, { min: settings.rep_min, max: settings.rep_max }).catch(() => null);
  return (
    <LargeTitlePage title="Rep ranges" left={BACK}>
      {exercises === null ? (
        <InsetGroup>
          <Row label="Could not load your exercises from Hevy." />
          <RetryRow />
        </InsetGroup>
      ) : (
        <RepRangeList exercises={exercises} />
      )}
    </LargeTitlePage>
  );
}
