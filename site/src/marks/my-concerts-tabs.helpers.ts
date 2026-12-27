import { MINE_HIGHLIGHTS_PATH, MINE_PATH } from "@/account/mine.helpers";
import type { Translate } from "@/i18n/index";
import { BAND_PARAM } from "@/live/live-index-page.helpers";
import type { TabLink } from "@/shared/tab-links";

export type MyConcertsTab = "list" | "highlights";

/** My concerts' two views: every concert as a list, or one band's highlights. */
export function myConcertsTabs(
  open: MyConcertsTab,
  t: Translate<"myConcerts.tabs.label" | "myConcerts.tabs.list" | "myConcerts.tabs.highlights">,
): { label: string; tabs: TabLink[] } {
  return {
    label: t("myConcerts.tabs.label"),
    tabs: [
      { href: MINE_PATH, text: t("myConcerts.tabs.list"), current: open === "list" },
      {
        href: MINE_HIGHLIGHTS_PATH,
        text: t("myConcerts.tabs.highlights"),
        current: open === "highlights",
      },
    ],
  };
}

/** The tabs keeping the band picked on either, so switching views stays on it. */
export function withPickedBand(tabs: TabLink[], band: string | null): TabLink[] {
  if (!band) return tabs;
  const query = new URLSearchParams({ [BAND_PARAM]: band });
  return tabs.map((tab) => ({ ...tab, href: `${tab.href}?${query}` }));
}
