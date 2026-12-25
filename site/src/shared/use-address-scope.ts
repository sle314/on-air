import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useOptimistic, useTransition } from "react";
import { nextAddress } from "@/shared/address-scope.helpers";
import { withQuery } from "@/shared/urls";

/** The query as the visitor last asked for it, and a way to change one filter.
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

export type AddressQuery = ReturnType<typeof useAddressQuery>;

/** The query a page's pickers share with the results they filter, which then know when a
 * pick is loading, though drawn on the server apart from them. */
export const AddressQueryContext = createContext<AddressQuery | null>(null);

/** One query for the pickers and the results inside an `AddressScope`. */
export const useAddressScope = () => ({ query: useAddressQuery() });
