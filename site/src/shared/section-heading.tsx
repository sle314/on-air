import type { ReactNode } from "react";
import { SectionHeadingRow, SectionTitle } from "@/shared/section-heading.style";

export function SectionHeading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <SectionHeadingRow>
      <SectionTitle>{children}</SectionTitle>
      {action}
    </SectionHeadingRow>
  );
}
