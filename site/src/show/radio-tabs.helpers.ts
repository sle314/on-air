import type { Translate } from "@/i18n/index";
import type { TabLink } from "@/shared/tab-links";
import { SHOWS_PATH } from "@/shared/urls";
import { STATS_PATHS } from "@/stats/stats-query";

export type RadioTab = "shows" | "stats";

export function radioTabsView(
  open: RadioTab,
  t: Translate<"shows.tabs.label" | "shows.tabs.shows" | "stats.title">,
): { label: string; tabs: TabLink[] } {
  return {
    label: t("shows.tabs.label"),
    tabs: [
      { href: SHOWS_PATH, text: t("shows.tabs.shows"), current: open === "shows" },
      { href: STATS_PATHS.highlights, text: t("stats.title"), current: open === "stats" },
    ],
  };
}
