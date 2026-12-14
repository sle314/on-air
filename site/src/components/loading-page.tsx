import type { ReactNode } from "react";
import { getMessages } from "@/i18n";

/** A page's loading placeholder: its skeletons, and one status saying it is loading. */
export function LoadingPage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <output className="sr-only">{getMessages().status.loading}</output>
      {children}
    </div>
  );
}
