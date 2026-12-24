import { useSelectedLayoutSegment } from "next/navigation";
import { openTabLinks, type SegmentTab } from "@/shared/segment-tabs.helpers";

export function useSegmentTabs(tabs: SegmentTab[]) {
  const open = useSelectedLayoutSegment();
  return { links: openTabLinks(tabs, open) };
}
