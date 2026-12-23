"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type LargeTitlePageProps = {
  title: string;
  left?: ReactNode;
  right?: ReactNode;
  /** Shown in the middle of the bar at all times, instead of the small title (the day switcher). */
  center?: ReactNode;
  children?: ReactNode;
};

/**
 * iOS navigation bar with a large title. The large title scrolls away; once it is out of view a
 * 44px bar shows the same title at 17px, centered, with a hairline and an opaque background.
 */
export function LargeTitlePage({ title, left, right, center, children }: LargeTitlePageProps) {
  const barRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const target = titleRef.current;
    const bar = barRef.current;
    if (!target || !bar || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setCollapsed(!entry.isIntersecting), {
      // The sticky bar covers the top of the viewport, so the title counts as out of view under it.
      rootMargin: `-${bar.offsetHeight}px 0px 0px 0px`,
      threshold: 0,
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-dvh bg-app text-label">
      <header
        ref={barRef}
        className={`sticky top-0 z-30 pt-[env(safe-area-inset-top)] nav-collapse ${collapsed ? "top-fade bg-app" : "bg-transparent"}`}
      >
        <div className="relative grid h-[44px] glass:h-[52px] grid-cols-[1fr_auto_1fr] items-center px-4">
          <div className="min-w-0 justify-self-start">{left}</div>
          {center !== undefined ? (
            <div className="glassy col-start-2 glass:rounded-full">{center}</div>
          ) : (
            <div
              aria-hidden="true"
              className={`glassy col-start-2 max-w-[60vw] glass:rounded-full glass:px-5 glass:py-2.5 truncate text-center text-[17px] font-semibold nav-collapse ${collapsed ? "opacity-100" : "opacity-0"}`}
            >
              {title}
            </div>
          )}
          <div className="min-w-0 justify-self-end">{right}</div>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-px origin-bottom bg-separator glass:hidden nav-collapse ${collapsed ? "opacity-100" : "opacity-0"}`}
            style={{ transform: "scaleY(0.5)" }}
          />
        </div>
      </header>
      <main className="px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <h1 ref={titleRef} className="mt-1 text-[34px] leading-[41px] font-bold tracking-[0.37px] text-label">
          {title}
        </h1>
        <div className="page-body mt-4">{children}</div>
      </main>
    </div>
  );
}
