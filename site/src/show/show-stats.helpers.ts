import type { SearchParams } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";

/** The tab's address fields as the stats read them, the show named by the page. */
export function showStatsRequest(show: ShowSummary, raw: SearchParams): SearchParams {
  return { ...raw, show: show.slug };
}
