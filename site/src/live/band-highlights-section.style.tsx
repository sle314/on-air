import type { ReactNode } from "react";

export function BandHighlightsBox({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function BandCards({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}
