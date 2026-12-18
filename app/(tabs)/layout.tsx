import type { ReactNode } from "react";
import { TabBar } from "@/components/ui/TabBar";

/** Shell for the main screens: content above a fixed tab bar. */
export default function TabsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="pb-[calc(49px+env(safe-area-inset-bottom))]">
      {children}
      <TabBar />
    </div>
  );
}
