import type { ReactNode } from "react";

type DestructiveButtonProps = {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
};

/** Full-width button for destructive actions: red text on the grouped background. */
export function DestructiveButton({ children, onClick, disabled = false }: DestructiveButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-[50px] w-full items-center justify-center rounded-[12px] bg-group text-[17px] font-semibold text-destructive active:bg-fill disabled:opacity-40"
    >
      {children}
    </button>
  );
}
