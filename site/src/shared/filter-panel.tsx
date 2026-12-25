import type { ReactNode } from "react";
import { FilterPanelBox } from "@/shared/filter-panel.style";

/** Filters set apart from what they filter, in a tinted panel. What follows it dims while a
 * field in it marks itself `data-pending`, as one navigating on its own does. */
export function FilterPanel({ children }: { children: ReactNode }) {
  return <FilterPanelBox>{children}</FilterPanelBox>;
}
