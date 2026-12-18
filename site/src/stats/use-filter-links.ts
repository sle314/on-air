import { APPLIED_LIST_ID } from "@/stats/applied-filters.helpers";

export function useFilterLinks() {
  return {
    // The link goes with the filter it removes, so focus moves to the list, which stays.
    focusList: () => document.getElementById(APPLIED_LIST_ID)?.focus(),
  };
}
