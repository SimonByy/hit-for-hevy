import type { ReactNode } from "react";

/**
 * Fixed action bar at the bottom of a screen, above the home indicator,
 * or above the tab bar inside the tabs layout (which sets --tab-offset and --bar-safe).
 * Renders a spacer of the same height so content is not hidden behind it.
 */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div aria-hidden="true" className="h-[calc(74px+var(--bar-safe,env(safe-area-inset-bottom)))]" />
      <div className="bottom-fade fixed inset-x-0 bottom-[var(--tab-offset,0px)] z-30 border-t-[0.5px] border-separator bg-app px-4 glass:border-0 glass:px-5 pt-3 pb-[calc(var(--bar-safe,env(safe-area-inset-bottom))+12px)]">
        {children}
      </div>
    </>
  );
}
