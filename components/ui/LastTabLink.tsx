"use client";

import { useSyncExternalStore } from "react";
import { BackLink } from "@/components/ui/BackLink";
import { lastTab } from "@/lib/last-tab";

const never = () => () => undefined;

/** Back from Settings to the tab it was opened from. */
export function LastTabLink() {
  return <BackLink href={useSyncExternalStore(never, lastTab, () => "/today")} />;
}
