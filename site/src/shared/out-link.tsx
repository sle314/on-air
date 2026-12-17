import type { ReactNode } from "react";
import { webUrl } from "@/shared/urls";

/** A link to another site in a new tab, or plain text when the address isn't http(s). */
export function OutLink({ href, children }: { href: string | null; children: ReactNode }) {
  const safe = href ? webUrl(href) : undefined;
  if (!safe) return children;
  return (
    <a href={safe} className="hover:underline" rel="noopener noreferrer" target="_blank">
      {children}
    </a>
  );
}
