import { Suspense } from "react";
import { WeekScreen } from "@/components/screens/WeekScreen";
import { BackLink } from "@/components/ui/BackLink";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { requireOnboardedViewer } from "@/lib/viewer-server";

type Search = Promise<{ from?: string | string[]; week?: string | string[] }>;

/** One week on one screen: workouts, PRs, targets and the biggest step forward. */
export default function WeekPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<LargeTitlePage title="Your week" />}>
      <Week searchParams={searchParams} />
    </Suspense>
  );
}

async function Week({ searchParams }: { searchParams: Search }) {
  await requireOnboardedViewer();
  const { from, week } = await searchParams;
  const back = from === "today" ? <BackLink href="/today" label="Today" /> : <BackLink href="/progress" />;
  return (
    <LargeTitlePage title="Your week" left={back}>
      <WeekScreen startWith={week === "last" ? "last" : "this"} />
    </LargeTitlePage>
  );
}
