import { useSearchParams } from "next/navigation";
import { BAND_PARAM } from "@/live/live-index-page.helpers";
import { withPickedBand } from "@/marks/my-concerts-tabs.helpers";
import type { TabLink } from "@/shared/tab-links";

export function useMyConcertsTabs(tabs: TabLink[]) {
  const band = useSearchParams().get(BAND_PARAM);
  return { links: withPickedBand(tabs, band) };
}
