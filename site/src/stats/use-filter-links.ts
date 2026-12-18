import type { MouseEvent } from "react";
import { APPLIED_LIST_ID } from "@/stats/applied-filters.helpers";

export function useFilterLinks() {
  return {
    // The link goes with the filter it removes, so focus moves to the list, which stays; a
    // click opening another tab or window leaves this page, and its focus, as it is.
    focusList: (event: MouseEvent) => {
      const elsewhere =
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
      if (!elsewhere) document.getElementById(APPLIED_LIST_ID)?.focus();
    },
  };
}
