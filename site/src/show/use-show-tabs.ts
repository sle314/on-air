import { useSelectedLayoutSegment } from "next/navigation";
import { openTabLinks, type ShowTab } from "@/show/show-tabs.helpers";

export function useShowTabs(tabs: ShowTab[]) {
  const open = useSelectedLayoutSegment();
  return { links: openTabLinks(tabs, open) };
}
