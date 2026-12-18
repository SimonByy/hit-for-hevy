import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** Back button for the navigation bar: chevron and text in the accent color. */
export function BackLink({ href, label = "Back" }: { href: string; label?: string }) {
  return (
    <Link href={href} className="-ml-2 flex min-h-[44px] items-center gap-0.5 pr-2 text-[17px] text-accent">
      <ChevronLeft size={24} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}
