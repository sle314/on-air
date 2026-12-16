import type { ReactNode } from "react";

export function SectionHeading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="font-heading text-lg font-semibold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}
