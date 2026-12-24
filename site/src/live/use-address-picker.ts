import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ChangeEvent, useOptimistic, useTransition } from "react";
import { withQuery } from "@/shared/urls";

/** The choice shown under `param`, and a handler moving to another, back to the first page.
 * The pick shows at once and stays while the next page loads, which a controlled select would
 * otherwise undo until the address changes. */
export function useAddressPicker(param: string, picked?: string) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [shown, show] = useOptimistic(picked ?? search.get(param) ?? "");
  const [pending, startTransition] = useTransition();
  return {
    id: `pick-${param}`,
    shown,
    pending,
    pick: (event: ChangeEvent<HTMLSelectElement>) => {
      const value = event.target.value;
      const next = new URLSearchParams(search);
      next.delete("page");
      if (value) next.set(param, value);
      else next.delete(param);
      startTransition(() => {
        show(value);
        router.push(withQuery(pathname, next), { scroll: false });
      });
    },
  };
}
