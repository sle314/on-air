"use client";

import type { ReactNode } from "react";
import { TableBodyBox } from "@/show/table-body.style";
import { useTableBody } from "@/show/use-table-body";

/** What a table's filter panel filters, dimmed and busy while a pick in the panel loads. */
export function TableBody({ children }: { children: ReactNode }) {
  const { busy } = useTableBody();
  return <TableBodyBox busy={busy}>{children}</TableBodyBox>;
}
