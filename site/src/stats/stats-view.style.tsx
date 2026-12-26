import type { ReactNode } from "react";

export function ShowPromptStack({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}
