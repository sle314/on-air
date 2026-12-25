import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

export function TableBodyBox({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div aria-busy={busy} className={cn("space-y-4 transition-opacity", busy && "opacity-60")}>
      {children}
    </div>
  );
}
