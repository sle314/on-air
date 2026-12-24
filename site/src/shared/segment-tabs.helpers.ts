import type { TabLink } from "@/shared/tab-links";

export interface SegmentTab {
  /** The tab's route segment under the layout; null for the layout's own page. */
  segment: string | null;
  href: string;
  text: string;
}

export const openTabLinks = (tabs: SegmentTab[], open: string | null): TabLink[] =>
  tabs.map(({ href, text, segment }) => ({ href, text, current: segment === open }));
