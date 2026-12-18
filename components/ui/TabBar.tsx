"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { CalendarDays, Dumbbell, Settings as SettingsIcon, type LucideIcon } from "lucide-react";

const TABS: readonly { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/today", label: "Today", icon: Dumbbell },
  { href: "/plan", label: "Plan", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

/**
 * Fixed bottom tab bar for the three main screens. The address is runtime data on pages with a date
 * in it, so the bar first renders without a selected tab and fills that in as it streams.
 */
export function TabBar() {
  return (
    <Suspense fallback={<TabBarView pathname={null} />}>
      <TabBarWithPath />
    </Suspense>
  );
}

function TabBarWithPath() {
  return <TabBarView pathname={usePathname()} />;
}

function TabBarView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-separator bg-tab-bar pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex h-[49px]">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
          return (
            <li key={href} className="flex flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex w-full flex-col items-center justify-center gap-0.5 ${active ? "text-accent" : "text-secondary"}`}
              >
                <Icon width={26} height={26} strokeWidth={2} stroke="currentColor" aria-hidden="true" focusable="false" className="shrink-0" />
                <span className="text-[10px] leading-[12px] font-medium">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
