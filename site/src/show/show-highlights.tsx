import { getTranslations } from "next-intl/server";
import { FilterBar } from "@/shared/filter-bar";
import { ListNote } from "@/shared/list-page";
import { type SearchParams, showSectionPath } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";
import { showHighlightsHref, showHighlightsRequest } from "@/show/show-highlights.helpers";
import { AppliedFilters } from "@/stats/applied-filters";
import { LISTED } from "@/stats/highlights";
import { HighlightsTab } from "@/stats/highlights-tab";
import { airedInTurn, playedTogether } from "@/stats/queries";
import { RadioFilters } from "@/stats/radio-filters";
import { loadScope, loadStats } from "@/stats/stats-data";
import { StatsBody, StatsResults } from "@/stats/stats-frame";
import { parseStatsQuery } from "@/stats/stats-query";
import { statsView } from "@/stats/stats-view.helpers";

/** A show's highlights, with every filter of the radio's stats page but the show. */
export async function ShowHighlights({ show, raw }: { show: ShowSummary; raw: SearchParams }) {
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const scope = await loadScope(show.id, parseStatsQuery(showHighlightsRequest(show, raw)));
  const data = await loadStats(scope);
  const stats = statsView({
    tab: "highlights",
    show,
    data,
    t,
    tc,
    hrefOf: showHighlightsHref(show),
  });
  const [together, inTurn] = stats.highlights
    ? await Promise.all([
        playedTogether(scope.counted, stats.pairsAmong, LISTED),
        airedInTurn(scope.counted, stats.pairsAmong, LISTED),
      ])
    : [[], []];
  return (
    <StatsBody>
      <FilterBar
        action={showSectionPath(show.slug, "highlights")}
        spacedRows
        filters={<RadioFilters view={stats} data={data} />}
      >
        <StatsResults
          applied={
            stats.applied.filters.length > 0 && (
              <AppliedFilters
                filters={stats.applied.filters}
                clearAllHref={stats.applied.clearAllHref}
              />
            )
          }
          counted={stats.countedLine}
        >
          {stats.emptyNote ? (
            <ListNote>{stats.emptyNote}</ListNote>
          ) : (
            stats.highlights && (
              <HighlightsTab
                query={data.query}
                scope={data.counted}
                input={stats.highlights}
                together={together}
                inTurn={inTurn}
                episodes={data.countedEpisodes}
                inRange={data.inRange}
                focusAmong={stats.focusAmong}
              />
            )
          )}
        </StatsResults>
      </FilterBar>
    </StatsBody>
  );
}
