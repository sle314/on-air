import { use } from "react";
import { PanelBase, type PanelSource } from "@/stats/panel-scope";

export function usePanelSource(): PanelSource {
  const source = use(PanelBase);
  if (source === null) throw new Error("a highlights popover is outside a PanelScope");
  return source;
}
