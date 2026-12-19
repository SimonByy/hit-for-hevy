import type { ReactNode } from "react";
import { TimezoneSync } from "@/components/screens/TimezoneSync";
import { TabBar } from "@/components/ui/TabBar";

/**
 * Shell for the main screens: content above a fixed tab bar.
 * --tab-offset / --bar-safe let a BottomBar sit on top of the tab bar instead of under it.
 */
export default function TabsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="pb-[calc(49px+env(safe-area-inset-bottom))] [--tab-offset:calc(49px+env(safe-area-inset-bottom))] [--bar-safe:0px]">
      {children}
      <TabBar />
      <TimezoneSync />
    </div>
  );
}
