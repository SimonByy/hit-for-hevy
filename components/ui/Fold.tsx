"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

type FoldProps = {
  title: string;
  /** What is set now, next to the title while it is closed. */
  summary?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
};

/** A group of settings that opens when its title is tapped. Closed at first; what is inside keeps its state. */
export function Fold({ title, summary, footer, children }: FoldProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="mx-4 mb-3">
      <div className={`overflow-hidden rounded-[10px] bg-group ${open ? "inset-group" : ""}`}>
        <h2>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
            className="flex min-h-[52px] w-full items-center gap-3 px-4 py-[11px] text-left text-[17px] active:bg-fill"
          >
            <span className="shrink-0 font-semibold text-label">{title}</span>
            <span className="tnum min-w-0 flex-1 truncate text-right text-[15px] text-secondary">{open ? null : summary}</span>
            <ChevronDown
              size={18}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-secondary transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
            />
          </button>
        </h2>
        <div id={id} hidden={!open} className="inset-group">
          {children}
        </div>
      </div>
      {footer && open ? <div className="px-4 pt-2 pb-3 text-[13px] leading-[18px] text-secondary">{footer}</div> : null}
    </section>
  );
}
