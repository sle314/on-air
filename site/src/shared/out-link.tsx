import type { ReactNode } from "react";
import { outLinkView } from "@/shared/out-link.helpers";
import { NewTabLink } from "@/shared/out-link.style";

/** A link to another site in a new tab, or plain text when the address isn't http(s). */
export function OutLink({ href, children }: { href: string | null; children: ReactNode }) {
  const { safeHref } = outLinkView(href);
  if (!safeHref) return children;
  return <NewTabLink href={safeHref}>{children}</NewTabLink>;
}
