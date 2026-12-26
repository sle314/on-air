import type { ReactNode } from "react";

export function ShowLayoutStack({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function ShowPlayedLists({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}
