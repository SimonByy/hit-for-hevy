import type { ReactNode } from "react";

/**
 * Fixed action bar at the bottom of a screen, above the home indicator.
 * Renders a spacer of the same height so content is not hidden behind it.
 */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div aria-hidden="true" className="h-[calc(74px+env(safe-area-inset-bottom))]" />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t-[0.5px] border-separator bg-app px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        {children}
      </div>
    </>
  );
}
