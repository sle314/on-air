import { use } from "react";
import { AddressQueryContext } from "@/shared/use-address-scope";

/** Whether a pick of the pickers sharing the table's query is loading. */
export function useTableBody() {
  return { busy: use(AddressQueryContext)?.pending ?? false };
}
