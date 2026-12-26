"use client";

import { createContext, type ReactNode } from "react";

export interface PanelSource {
  /** The route the popovers load from. */
  api: string;
  /** The page's query, which every popover's address carries. */
  base: string;
}

export const PanelBase = createContext<PanelSource | null>(null);

/** Where every highlights popover under it loads from. */
export function PanelScope({ api, base, children }: PanelSource & { children: ReactNode }) {
  return <PanelBase value={{ api, base }}>{children}</PanelBase>;
}
