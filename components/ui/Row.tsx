import Link from "next/link";
import type { ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";

type RowProps = {
  label: ReactNode;
  value?: ReactNode;
  /** Right-side control (for example a Stepper). Shown before the chevron. */
  trailing?: ReactNode;
  chevron?: boolean;
  checked?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
};

/** One row of an InsetGroup. Becomes a link or button when interactive. */
export function Row({
  label,
  value,
  trailing,
  chevron = false,
  checked = false,
  destructive = false,
  disabled = false,
  href,
  onClick,
}: RowProps) {
  const interactive = href !== undefined || onClick !== undefined;
  const className = [
    "flex min-h-[44px] w-full items-center gap-3 px-4 py-[11px] text-left text-[17px]",
    interactive && !disabled ? "active:bg-fill" : "",
    disabled ? "opacity-40" : "",
  ].join(" ");

  const content = (
    <>
      <span className={`min-w-0 flex-1 ${destructive ? "text-destructive" : "text-label"}`}>{label}</span>
      {value !== undefined && value !== null && value !== false ? (
        <span className="tnum max-w-[60%] text-right text-secondary">{value}</span>
      ) : null}
      {trailing}
      {chevron ? <ChevronRight size={18} strokeWidth={2} className="shrink-0 text-secondary" aria-hidden="true" /> : null}
      {checked ? <Check size={20} strokeWidth={2} className="shrink-0 text-accent" aria-hidden="true" /> : null}
    </>
  );

  if (href !== undefined && !disabled) {
    // Files and other sites need a real page load, not client-side routing.
    if (/\.[a-z0-9]+$/i.test(href) || /^https?:/.test(href)) {
      return (
        <a href={href} className={className}>
          {content}
        </a>
      );
    }
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  if (onClick !== undefined) {
    return (
      <button type="button" onClick={onClick} disabled={disabled} className={className}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}
