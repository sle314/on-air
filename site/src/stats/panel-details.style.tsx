import type { ReactNode } from "react";

export function PanelStatus({ children }: { children: ReactNode }) {
  return <div className="sr-only">{children}</div>;
}
