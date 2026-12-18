import type { ReactNode } from "react";

type InsetGroupProps = {
  header?: string;
  footer?: ReactNode;
  children: ReactNode;
};

/** iOS grouped table section. Rows are direct children; hairlines are drawn by globals.css. */
export function InsetGroup({ header, footer, children }: InsetGroupProps) {
  return (
    <section className="mx-4 mb-6">
      {header ? (
        <h2 className="px-4 pb-2 text-[13px] leading-[18px] uppercase text-secondary">{header}</h2>
      ) : null}
      <div className="inset-group overflow-hidden rounded-[10px] bg-group">{children}</div>
      {footer ? <div className="px-4 pt-2 text-[13px] leading-[18px] text-secondary">{footer}</div> : null}
    </section>
  );
}
