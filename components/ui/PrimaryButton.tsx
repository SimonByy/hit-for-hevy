import type { ReactNode } from "react";

type PrimaryButtonProps = {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
};

const shape =
  "flex h-[50px] w-full items-center justify-center rounded-[12px] bg-accent text-[17px] font-semibold text-on-accent active:opacity-80 disabled:opacity-40";

/** Full-width filled button. Renders a plain link when href is set (for full-page navigation). */
export function PrimaryButton({ children, href, onClick, disabled = false, type = "button" }: PrimaryButtonProps) {
  if (href !== undefined) {
    return (
      <a href={href} className={shape}>
        {children}
      </a>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={shape}>
      {children}
    </button>
  );
}
