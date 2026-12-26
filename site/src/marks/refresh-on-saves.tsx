"use client";

import { useRefreshOnSaves } from "@/marks/use-refresh-on-saves";
import type { VisitorList } from "@/marks/visitor-stores";

/** Keeps a page drawn from one of the visitor's lists in step with it; draws nothing. */
export function RefreshOnSaves({ of, focusIds }: { of: VisitorList; focusIds: readonly string[] }) {
  useRefreshOnSaves(of, focusIds);
  return null;
}
