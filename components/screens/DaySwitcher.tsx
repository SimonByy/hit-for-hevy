"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

type DaySwitcherProps = {
  label: string;
  prevHref: string | null;
  nextHref: string | null;
  prevLabel: string | null;
  nextLabel: string | null;
};

const SWIPE_MIN_PX = 70;
/** Swipes that start this close to a screen edge belong to the system (iOS back gesture). */
const EDGE_PX = 24;

/**
 * "‹ Today ›" in the middle of the navigation bar. The arrows and a horizontal swipe on the page
 * (finger to the left = the next day) move between days.
 */
export function DaySwitcher({ label, prevHref, nextHref, prevLabel, nextLabel }: DaySwitcherProps) {
  const router = useRouter();

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    const onStart = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      const x = event.touches[0]?.clientX ?? 0;
      // Leave inputs, segmented controls, open sheets (and their backdrop) and the screen edges alone.
      if (
        event.touches.length !== 1 ||
        document.querySelector("[role=dialog]") !== null ||
        target?.closest("input, textarea, [role=radiogroup], [data-no-swipe]") ||
        x < EDGE_PX ||
        x > window.innerWidth - EDGE_PX
      ) {
        start = null;
        return;
      }
      start = { x, y: event.touches[0].clientY };
    };
    const onEnd = (event: TouchEvent) => {
      if (start === null) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      start = null;
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dy) > Math.abs(dx) * 0.5) return;
      const href = dx < 0 ? nextHref : prevHref;
      if (href !== null) router.push(href);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
    };
  }, [nextHref, prevHref, router]);

  const arrow = "flex h-11 w-11 items-center justify-center text-secondary active:opacity-50";
  return (
    <nav aria-label="Day" className="flex items-center">
      {prevHref !== null ? (
        <Link href={prevHref} className={arrow} aria-label={`Previous day: ${prevLabel ?? ""}`}>
          <ChevronLeft size={20} strokeWidth={2.25} aria-hidden="true" />
        </Link>
      ) : (
        <span className="w-11" aria-hidden="true" />
      )}
      <span className="min-w-[88px] text-center text-[17px] font-semibold text-label">
        {label}
      </span>
      {nextHref !== null ? (
        <Link href={nextHref} className={arrow} aria-label={`Next day: ${nextLabel ?? ""}`}>
          <ChevronRight size={20} strokeWidth={2.25} aria-hidden="true" />
        </Link>
      ) : (
        <span className="w-11" aria-hidden="true" />
      )}
    </nav>
  );
}
