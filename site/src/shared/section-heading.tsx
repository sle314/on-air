import type { ReactNode } from "react";
import { SectionHeadingRow, SectionTitle } from "@/shared/section-heading.style";

/** A section's heading; one with an id can be given focus, as when what had it went away. */
export function SectionHeading({
  children,
  action,
  id,
}: {
  children: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <SectionHeadingRow>
      <SectionTitle id={id}>{children}</SectionTitle>
      {action}
    </SectionHeadingRow>
  );
}
