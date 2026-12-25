"use client";

import type { ReactNode } from "react";
import { useAddressBusy } from "@/live/use-address-picker";
import { TableBodyBox } from "@/show/table-body.style";

/** What a table's filter panel filters, dimmed and busy while a pick in the panel loads. */
export function TableBody({ children }: { children: ReactNode }) {
  const { busy } = useAddressBusy();
  return <TableBodyBox busy={busy}>{children}</TableBodyBox>;
}
