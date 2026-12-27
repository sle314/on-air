import { MINE_HIGHLIGHTS_PATH, MINE_PATH } from "@/account/mine.helpers";
import type { Translate } from "@/i18n/index";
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
