import type { ReactNode } from "react";

export function TableStack({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function TableChoicesRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-6 gap-y-2">{children}</div>;
}

/** What the filter panel above it filters, dimmed while a field in the panel loads. */
export function TableBody({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4 transition-opacity peer-has-[[data-pending]]:opacity-60">
      {children}
    </div>
  );
}
