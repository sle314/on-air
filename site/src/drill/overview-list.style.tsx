import type { ReactNode } from "react";

export function OverviewListStack({ children }: { children: ReactNode }) {
  return <div className="space-y-3">{children}</div>;
}

export function OverviewNote({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}
