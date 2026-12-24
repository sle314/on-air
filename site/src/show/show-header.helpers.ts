import type { Translate } from "@/i18n/index";
import { showPath, showSectionPath } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";
import type { ShowTab } from "@/show/show-tabs.helpers";

const SECTIONS = ["songs", "artists", "episodes"] as const;

type ShowHeaderText = Translate<
  "show.progress" | "show.incomplete" | "tabs.overview" | `tabs.${(typeof SECTIONS)[number]}`
>;

export function showHeaderView(show: ShowSummary, t: ShowHeaderText) {
  const tabs: ShowTab[] = [
    { segment: null, href: showPath(show.slug), text: t("tabs.overview") },
    ...SECTIONS.map((section) => ({
      segment: section,
      href: showSectionPath(show.slug, section),
      text: t(`tabs.${section}`),
    })),
  ];
  return {
    favorite: { kind: "show", ref: show.slug } as const,
    progress: t("show.progress", { analysed: show.analysed, listed: show.listed }),
    incomplete:
      show.incomplete > 0 ? ` · ${t("show.incomplete", { count: show.incomplete })}` : null,
    tabs,
  };
}
