import { Settings } from "lucide-react";
import Link from "next/link";

/** The gear at the top right of every tab. */
export function SettingsLink() {
  return (
    <Link
      href="/settings"
      aria-label="Settings"
      className="glassy -mr-2.5 flex h-11 w-11 items-center justify-center text-accent active:opacity-50 glass:mr-0 glass:rounded-full glass:text-label"
    >
      <Settings size={22} strokeWidth={2} aria-hidden="true" />
    </Link>
  );
}
