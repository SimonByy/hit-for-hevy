import { LoaderCircle } from "lucide-react";

/** Small iOS-style activity indicator. Static when reduced motion is on. */
export function Spinner() {
  return <LoaderCircle size={20} strokeWidth={2} className="spin-slow shrink-0 text-secondary" aria-hidden="true" />;
}
