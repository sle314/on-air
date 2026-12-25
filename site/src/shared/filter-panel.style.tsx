import type { ReactNode } from "react";

export function FilterPanelBox({ children }: { children: ReactNode }) {
  return (
    <div className="peer flex flex-wrap items-end gap-x-3 gap-y-2.5 rounded-xl border border-border bg-muted/50 px-3 py-2.5 dark:bg-card">
      {children}
    </div>
  );
}
