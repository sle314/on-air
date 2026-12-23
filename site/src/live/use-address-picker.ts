import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ChangeEvent } from "react";
import { withQuery } from "@/shared/urls";

/** The choice the address picks under `param`, and a handler moving to another, back to the
 * first page. */
export function useAddressPicker(param: string) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  return {
    id: `pick-${param}`,
    picked: search.get(param) ?? "",
    pick: (event: ChangeEvent<HTMLSelectElement>) => {
      const next = new URLSearchParams(search);
      next.delete("page");
      if (event.target.value) next.set(param, event.target.value);
      else next.delete(param);
      router.push(withQuery(pathname, next), { scroll: false });
    },
  };
}
