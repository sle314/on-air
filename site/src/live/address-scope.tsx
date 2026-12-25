"use client";

import type { ReactNode } from "react";
import { AddressQueryContext, useAddressQuery } from "@/live/use-address-picker";

/** Lets the pickers inside it and the table they filter share one query, so the table says
 * it's busy while a pick loads. */
export function AddressScope({ children }: { children: ReactNode }) {
  const query = useAddressQuery();
  return <AddressQueryContext value={query}>{children}</AddressQueryContext>;
}
