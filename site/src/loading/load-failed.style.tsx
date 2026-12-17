import type { ReactNode } from "react";

export function LoadFailedMessage({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-3 py-2 text-sm text-muted-foreground">{children}</p>;
}
