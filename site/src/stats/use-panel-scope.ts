import { use } from "react";
import { PanelBase } from "@/stats/panel-scope";

export function usePanelBase(): string {
  const base = use(PanelBase);
  if (base === null) throw new Error("a highlights popover is outside a PanelScope");
  return base;
}
