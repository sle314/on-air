import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ChangeEvent } from "react";
import { TOUR_PARAM } from "@/live/tours.helpers";
import { withQuery } from "@/shared/urls";

/** The tour the address picks, and a handler moving to another, back to the first page. */
export function useTourPicker() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  return {
    picked: search.get(TOUR_PARAM) ?? "",
    pick: (event: ChangeEvent<HTMLSelectElement>) => {
      const next = new URLSearchParams(search);
      next.delete("page");
      if (event.target.value) next.set(TOUR_PARAM, event.target.value);
      else next.delete(TOUR_PARAM);
      router.push(withQuery(pathname, next), { scroll: false });
    },
  };
}
