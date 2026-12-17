import type { ReactNode } from "react";
import { ClearButtonLink } from "@/shared/clear-link.style";

/** A quiet button-styled link that drops a filter. */
export function ClearLink({ href, children }: { href: string; children: ReactNode }) {
  return <ClearButtonLink href={href}>{children}</ClearButtonLink>;
}
