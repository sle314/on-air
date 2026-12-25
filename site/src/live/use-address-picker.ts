import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ChangeEvent, createContext, use, useOptimistic, useTransition } from "react";
import { nextAddress, shownChoice, type ToggleChoice, toggleLink } from "@/live/address.helpers";
import { withQuery } from "@/shared/urls";

/** The query as the visitor last asked for it, with the address one filter's change leads to
 * and a way to make that change.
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
    hrefOf: (param: string, value: string | null) =>
      withQuery(pathname, nextAddress(query, param, value)),
    go: (param: string, value: string | null) => {
      const next = nextAddress(query, param, value);
      startTransition(() => {
        showQuery(next.toString());
        router.push(withQuery(pathname, next), { scroll: false });
      });
    },
  };
}

export type AddressQuery = ReturnType<typeof useAddressQuery>;

/** The query a page's pickers share with the results they filter, which then know when a
 * pick is loading, though drawn on the server apart from them. */
export const AddressQueryContext = createContext<AddressQuery | null>(null);

/** Whether a pick of the pickers around is loading, for the results they filter. */
export function useAddressBusy() {
  return { busy: use(AddressQueryContext)?.pending ?? false };
}

export interface PickerChoice {
  param: string;
  label: string;
  allText?: string;
  /** The choice the server settled on, which may differ from the address after a fallback. */
  picked?: string;
  options: { value: string; text: string }[];
}

export interface AddressFields {
  links: NonNullable<ReturnType<typeof toggleLink>>[];
  pending: boolean;
  hasControls: boolean;
  choices: (PickerChoice & { id: string; shown: string })[];
  pick: (param: string, event: ChangeEvent<HTMLSelectElement>) => void;
}

/** Each picker with the choice it shows, which stays while the next page loads, as a
 * controlled select would otherwise undo it until the address changes; and the toggles' links. */
export function useAddressFilters(
  pickers: PickerChoice[],
  toggles: readonly ToggleChoice[] = [],
): AddressFields {
  const own = useAddressQuery();
  const { query, loaded, pending, hrefOf, go } = use(AddressQueryContext) ?? own;
  const asked = new URLSearchParams(query);
  const links = toggles
    .map((toggle) => toggleLink(toggle, asked, hrefOf, go))
    .filter((link) => link !== null);
  return {
    links,
    pending,
    hasControls: pickers.length > 0 || links.length > 0,
    choices: pickers.map((picker) => ({
      ...picker,
      id: `pick-${picker.param}`,
      shown: shownChoice(picker, asked, loaded),
    })),
    pick: (param: string, event: ChangeEvent<HTMLSelectElement>) => go(param, event.target.value),
  };
}
