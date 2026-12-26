import { getTranslations } from "next-intl/server";
import { CountryPicker } from "@/countries/country-filter";
import { FilterBar } from "@/shared/filter-bar";
import { FilterField } from "@/shared/filter-field";
import { FilterPanel } from "@/shared/filter-panel";
import { ListNote } from "@/shared/list-page";
import { type SearchParams, showSectionPath } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";
import { showHighlightsHref, showHighlightsRequest } from "@/show/show-highlights.helpers";
import { AppliedFilters } from "@/stats/applied-filters";
import { LISTED } from "@/stats/highlights";
import { HighlightsTab } from "@/stats/highlights-tab";
import { airedInTurn, playedTogether } from "@/stats/queries";
import { loadScope, loadStats } from "@/stats/stats-data";
import { DateInput } from "@/stats/stats-filters";
import { StatsBody, StatsResults } from "@/stats/stats-frame";
import { parseStatsQuery } from "@/stats/stats-query";
import { statsView } from "@/stats/stats-view.helpers";

/** A show's highlights, filtered by dates and countries, as a band's Highlights tab is. */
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
        filters={
          <FilterPanel>
            <FilterField id="show-highlights-from" label={t("stats.from")} clear={stats.fromClear}>
              <DateInput id="show-highlights-from" name="from" value={data.query.from} />
            </FilterField>
            <FilterField id="show-highlights-to" label={t("stats.to")} clear={stats.toClear}>
              <DateInput id="show-highlights-to" name="to" value={data.query.to} />
            </FilterField>
            {stats.countries && (
              <FilterField label={t("stats.countries")} clear={stats.countries.clear}>
                <CountryPicker filter={data.query} offered={stats.countries.offered} t={tc} />
              </FilterField>
            )}
          </FilterPanel>
        }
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
