import type { ReactNode } from "react";

export function DetailLoadingHeader({ children }: { children: ReactNode }) {
  return <div className="flex items-end gap-6">{children}</div>;
}
