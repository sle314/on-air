"use client";

import { createContext, type ReactNode } from "react";

export const PanelBase = createContext<string | null>(null);

/** The page's query, held once for every highlights popover under it. */
export function PanelScope({ base, children }: { base: string; children: ReactNode }) {
  return <PanelBase value={base}>{children}</PanelBase>;
}
