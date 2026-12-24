import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ChangeEvent, useOptimistic, useTransition } from "react";
import { nextAddress, shownChoice } from "@/live/address.helpers";
import { withQuery } from "@/shared/urls";

/** The query as the visitor last asked for it, and a way to change one filter in it.
 * Next writes the address only once a page has loaded, so a second change made meanwhile
 * builds on this query rather than the address, which would undo the first. */
export function useAddressQuery() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [query, showQuery] = useOptimistic(search.toString());
  const [pending, startTransition] = useTransition();
  return {
    query,
    /** The address of the page as loaded. */
    loaded: search,
    pending,
    go: (param: string, value: string | null) => {
      const next = nextAddress(query, param, value);
      startTransition(() => {
        showQuery(next.toString());
        router.push(withQuery(pathname, next), { scroll: false });
      });
    },
  };
}

export interface PickerChoice {
  param: string;
  label: string;
  allText?: string;
  /** The choice the server settled on, which may differ from the address after a fallback. */
  picked?: string;
  options: { value: string; text: string }[];
}

/** Each picker with the choice it shows, which stays while the next page loads, as a
 * controlled select would otherwise undo it until the address changes. */
export function useAddressFilters(pickers: PickerChoice[]) {
  const { query, loaded, pending, go } = useAddressQuery();
  const asked = new URLSearchParams(query);
  return {
    pending,
    hasPickers: pickers.length > 0,
    choices: pickers.map((picker) => ({
      ...picker,
      id: `pick-${picker.param}`,
      shown: shownChoice(picker, asked, loaded),
    })),
    pick: (param: string, event: ChangeEvent<HTMLSelectElement>) => go(param, event.target.value),
  };
}
