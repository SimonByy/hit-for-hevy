import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** Back button for the navigation bar: chevron and text in the accent color. */
export function BackLink({ href, label = "Back" }: { href: string; label?: string }) {
  return (
    <Link href={href} className="glassy -ml-2 flex min-h-[44px] items-center gap-0.5 pr-2 text-[17px] text-accent glass:ml-0 glass:rounded-full glass:pr-4 glass:pl-2 glass:text-label">
      <ChevronLeft size={24} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}
