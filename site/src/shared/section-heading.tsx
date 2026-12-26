import type { ReactNode } from "react";
import { SectionAllLink, SectionHeadingRow, SectionTitle } from "@/shared/section-heading.style";

/** A section's heading, with a link to all of what it shows a part of when given one; one with
 * an id can be given focus, as when what had it went away. */
export function SectionHeading({
  children,
  action,
  all,
  id,
}: {
  children: ReactNode;
  action?: ReactNode;
  all?: { href: string; text: string };
  id?: string;
}) {
  return (
    <SectionHeadingRow>
      <SectionTitle id={id}>{children}</SectionTitle>
      {action}
      {all && <SectionAllLink href={all.href}>{all.text}</SectionAllLink>}
    </SectionHeadingRow>
  );
}
