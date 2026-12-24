"use client";

import { useRefreshOnMarks } from "@/marks/use-refresh-on-marks";

/** Keeps a page drawn from the visitor's concert marks in step with them; draws nothing. */
export function RefreshOnMarks({ focusIds }: { focusIds: readonly string[] }) {
  useRefreshOnMarks(focusIds);
  return null;
}
