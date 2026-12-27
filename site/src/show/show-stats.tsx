import { getTranslations } from "next-intl/server";
import { OverviewList } from "@/drill/overview-list";
import { FilterBar } from "@/shared/filter-bar";
import { ListColumns, ListNote } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { TabLinks } from "@/shared/tab-links";
import type { SearchParams, StatsTab } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";
import { showStatsRequest } from "@/show/show-stats.helpers";
import { ARTIST_TABLE, SONG_TABLE } from "@/show/table-specs";
import { AppliedFilters } from "@/stats/applied-filters";
import { LISTED } from "@/stats/highlights";
import { HighlightsTab } from "@/stats/highlights-tab";
import { airedInTurn, playedTogether } from "@/stats/queries";
import { RadioFilters } from "@/stats/radio-filters";
import { loadScope, loadStats } from "@/stats/stats-data";
import { StatsBody, StatsResults } from "@/stats/stats-frame";
import { parseStatsQuery } from "@/stats/stats-query";
import { statsView } from "@/stats/stats-view.helpers";

/** A show's stats under every radio filter: its highlights, or its most played songs and
 * artists. */
export async function ShowStats({
  show,
  searchParams,
  tab,
}: {
  show: ShowSummary;
  searchParams: Promise<SearchParams>;
  tab: StatsTab;
}) {
  const [t, tc, raw] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    searchParams,
  ]);
  const scope = await loadScope(show.id, parseStatsQuery(showStatsRequest(show, raw)));
  const data = await loadStats(scope);
  const view = statsView({ tab, show, data, t, tc });
  const [together, inTurn] = view.highlights
    ? await Promise.all([
        playedTogether(scope.counted, view.pairsAmong, LISTED),
        airedInTurn(scope.counted, view.pairsAmong, LISTED),
      ])
    : [[], []];
  return (
    <StatsBody>
      <FilterBar action={view.action} spacedRows filters={<RadioFilters view={view} data={data} />}>
        <StatsResults
          applied={
            <AppliedFilters
              filters={view.applied.filters}
              clearAllHref={view.applied.clearAllHref}
            />
          }
          counted={view.countedLine}
          tabs={<TabLinks label={t("stats.tabs")} tabs={view.tabs} />}
        >
          {view.emptyNote ? (
            <ListNote>{view.emptyNote}</ListNote>
          ) : view.highlights ? (
            <HighlightsTab
              query={data.query}
              scope={data.counted}
              input={view.highlights}
              together={together}
              inTurn={inTurn}
              episodes={data.countedEpisodes}
              inRange={data.inRange}
              focusAmong={view.focusAmong}
            />
          ) : (
            // Keyed so a filter change, a client navigation, closes rows opened for the old filters.
            <ListColumns key={view.filtersKey}>
              <section>
                <SectionHeading>{t("show.topSongs")}</SectionHeading>
                <OverviewList
                  searchParams={searchParams}
                  param="songs"
                  base={view.playedBase}
                  rows={view.played.songs}
                  spec={SONG_TABLE}
                  toRow={view.songRow}
                  label={view.songsPagesLabel}
                />
              </section>
              <section>
                <SectionHeading>{t("show.topArtists")}</SectionHeading>
                <OverviewList
                  searchParams={searchParams}
                  param="artists"
                  base={view.playedBase}
                  rows={view.played.artists}
                  spec={ARTIST_TABLE}
                  toRow={view.artistRow}
                  label={view.artistsPagesLabel}
                />
              </section>
            </ListColumns>
          )}
        </StatsResults>
      </FilterBar>
    </StatsBody>
  );
}
