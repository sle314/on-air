import type { ReactNode } from "react";

export function ShowPromptStack({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function ReleasedYears({ children }: { children: ReactNode }) {
  return <span className="flex gap-1.5">{children}</span>;
}
