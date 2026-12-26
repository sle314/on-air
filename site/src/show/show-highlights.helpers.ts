import type { Translate } from "@/i18n/index";
import type { ShowSummary } from "@/show/queries";
import { statsHref } from "@/stats/stats-query";

export function showHighlightsView(show: ShowSummary, t: Translate<"show.filterHighlights">) {
  return { filterHref: statsHref({ show: show.slug }), filterText: t("show.filterHighlights") };
}
