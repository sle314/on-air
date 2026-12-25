import { showFavorite } from "@/favorites/favorites.helpers";
import type { Translate } from "@/i18n/index";
import type { SegmentTab } from "@/shared/segment-tabs.helpers";
import { showPath, showSectionPath } from "@/shared/urls";
import { showProgress } from "@/show/progress.helpers";
import type { ShowSummary } from "@/show/queries";
import { statsHref } from "@/stats/stats-query";

const SECTIONS = ["songs", "artists", "episodes"] as const;

type ShowHeaderText = Translate<
  "show.progress" | "show.incomplete" | "tabs.overview" | `tabs.${(typeof SECTIONS)[number]}`
>;

export function showHeaderView(show: ShowSummary, t: ShowHeaderText) {
  const tabs: SegmentTab[] = [
    { segment: null, href: showPath(show.slug), text: t("tabs.overview") },
    ...SECTIONS.map((section) => ({
      segment: section,
      href: showSectionPath(show.slug, section),
      text: t(`tabs.${section}`),
    })),
  ];
  return {
    favorite: showFavorite(show),
    progress: showProgress(show, t),
    incomplete:
      show.incomplete > 0 ? ` · ${t("show.incomplete", { count: show.incomplete })}` : null,
    highlightsHref: show.analysed > 0 ? statsHref({ show: show.slug }) : null,
    tabs,
  };
}
