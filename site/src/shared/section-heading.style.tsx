import type { ReactNode } from "react";

export function SectionHeadingRow({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex items-baseline justify-between gap-4">{children}</div>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-heading text-lg font-semibold tracking-tight">{children}</h2>;
}
