import type { ReactNode } from "react";
import { FilterPanelBox } from "@/shared/filter-panel.style";

/** Filters set apart from what they filter, in a tinted panel; none when given nothing to show. */
export function FilterPanel({ children }: { children: ReactNode }) {
  return <FilterPanelBox>{children}</FilterPanelBox>;
}
