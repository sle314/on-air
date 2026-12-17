"use client";

import type { ReactNode } from "react";
import {
  DropdownArrow,
  DropdownButton,
  DropdownPanel,
  DropdownRoot,
  DropdownSummary,
} from "@/shared/dropdown.style";
import { useDropdown } from "@/shared/use-dropdown";

/** A button that opens a panel below it, closing on a click outside or Escape. Built on
 * <details>, so fields inside it stay in their form and submit while it is closed. */
export function Dropdown({
  summary,
  children,
  align = "start",
}: {
  summary: ReactNode;
  children: ReactNode;
  /** Which edge of the button the panel lines up with; "end" for buttons near the right. */
  align?: "start" | "end";
}) {
  const { detailsRef, panelRef, shift, syncOpen } = useDropdown();
  return (
    <DropdownRoot ref={detailsRef} onToggle={syncOpen}>
      <DropdownButton>
        <DropdownSummary>{summary}</DropdownSummary>
        <DropdownArrow />
      </DropdownButton>
      <DropdownPanel ref={panelRef} shift={shift} align={align}>
        {children}
      </DropdownPanel>
    </DropdownRoot>
  );
}
