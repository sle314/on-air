"use client";

import { useRefreshOnFavorites } from "@/favorites/use-refresh-on-favorites";

/** Keeps a page drawn from the visitor's favorites in step with them; draws nothing. */
export function RefreshOnFavorites({ focusIds }: { focusIds: readonly string[] }) {
  useRefreshOnFavorites(focusIds);
  return null;
}
