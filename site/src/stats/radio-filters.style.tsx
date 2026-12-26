import type { ReactNode } from "react";

export function ReleasedYears({ children }: { children: ReactNode }) {
  return <span className="flex gap-1.5">{children}</span>;
}
