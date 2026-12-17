"use client";

import { createContext, type ReactNode, use } from "react";

const PanelBase = createContext<string | null>(null);

/** The page's query, held once for every highlights popover under it. */
export function PanelScope({ base, children }: { base: string; children: ReactNode }) {
  return <PanelBase value={base}>{children}</PanelBase>;
}

export function usePanelBase(): string {
  const base = use(PanelBase);
  if (base === null) throw new Error("a highlights popover is outside a PanelScope");
  return base;
}
