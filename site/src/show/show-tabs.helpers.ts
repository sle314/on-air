import type { TabLink } from "@/shared/tab-links";

export interface ShowTab {
  /** The tab's route segment under the show; null for the overview. */
  segment: string | null;
  href: string;
  text: string;
}

export const openTabLinks = (tabs: ShowTab[], open: string | null): TabLink[] =>
  tabs.map(({ href, text, segment }) => ({ href, text, current: segment === open }));
