import { type SearchParams, showSectionPath, withQuery } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";
import { type StatsHref, statsParams } from "@/stats/stats-query";

/** The stats filters a show's Highlights tab offers; the rest stay on the stats page. */
const OFFERED = ["from", "to", "country", "except"];

/** The tab's address fields as the stats page reads them, the show named by the page. */
export function showHighlightsRequest(show: ShowSummary, raw: SearchParams): SearchParams {
  return { ...Object.fromEntries(OFFERED.map((name) => [name, raw[name]])), show: show.slug };
}

/** The tab's own address for a changed query, so its filter links stay on it. */
export function showHighlightsHref(show: ShowSummary): StatsHref {
  return (query) =>
    withQuery(showSectionPath(show.slug, "highlights"), statsParams({ ...query, show: null }));
}
