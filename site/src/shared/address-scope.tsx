"use client";

import type { ReactNode } from "react";
import { AddressQueryContext, useAddressScope } from "@/shared/use-address-scope";

/** Lets the pickers inside it and the table they filter share one query, so the table says
 * it's busy while a pick loads. */
export function AddressScope({ children }: { children: ReactNode }) {
  const { query } = useAddressScope();
  return <AddressQueryContext value={query}>{children}</AddressQueryContext>;
}
