"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Dumbbell, Settings as SettingsIcon, type LucideIcon } from "lucide-react";

const TABS: readonly { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/today", label: "Today", icon: Dumbbell },
  { href: "/plan", label: "Plan", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

/** Fixed bottom tab bar for the three main screens. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-separator bg-tab-bar pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex h-[49px]">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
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
