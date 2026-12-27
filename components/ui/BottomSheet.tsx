"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { closeOnBack } from "@/lib/sheet-back";

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Modal sheet from the bottom. Escape and the Android back button close it, focus stays inside, and focus returns on close. */
export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const active = document.activeElement;
    // The muscles on the body are SVG elements.
    const previous = active instanceof HTMLElement || active instanceof SVGElement ? active : null;
    const panel = panelRef.current;
    const focusables = () => (panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)) : []);
    const first = focusables()[0];
    if (first) {
      first.focus();
    } else {
      panel?.focus();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const items = focusables();
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (!firstItem || !lastItem) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);

  useEffect(() => (open ? closeOnBack(() => onCloseRef.current()) : undefined), [open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50">
      <div aria-hidden="true" className="backdrop-enter absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="sheet-enter absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[10px] glass:rounded-t-[28px] sheet-surface pb-[calc(env(safe-area-inset-bottom)+16px)] outline-none"
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-separator" />
        <h2 id={titleId} className="px-4 pt-3 pb-3 text-center text-[17px] font-semibold text-label">
          {title}
        </h2>
        <div className="pb-2">{children}</div>
      </div>
    </div>
  );
}
