import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { OverviewList } from "@/drill/overview-list";
import { FilterBar } from "@/shared/filter-bar";
import { FilterField } from "@/shared/filter-field";
import { FilterPanel } from "@/shared/filter-panel";
import { ListColumns, ListNote, ListPageHeader } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { SwitchLinks } from "@/shared/switch-links";
import { TabLinks } from "@/shared/tab-links";
import type { SearchParams } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { ARTIST_TABLE, SONG_TABLE } from "@/show/table-specs";
import { AppliedFilters } from "@/stats/applied-filters";
import { LISTED } from "@/stats/highlights";
import { HighlightsTab } from "@/stats/highlights-tab";
import { airedInTurn, playedTogether } from "@/stats/queries";
import { RadioFilters } from "@/stats/radio-filters";
import { loadScope, loadStats } from "@/stats/stats-data";
import { ShowSelect } from "@/stats/stats-filters";
import {
  StatsBody,
  StatsPage as StatsFrame,
  StatsLoading,
  StatsResults,
} from "@/stats/stats-frame";
import { STATS_PATHS, type StatsTab } from "@/stats/stats-query";
import { statsSwitch } from "@/stats/stats-switch.helpers";
import { CLEARS_ON_CHANGE, statsRequest, statsView } from "@/stats/stats-view.helpers";
import { ShowPromptStack } from "@/stats/stats-view.style";

interface Props {
  searchParams: Promise<SearchParams>;
  tab: StatsTab;
}

/** The stats page's heading and switch, with the chosen view below once the filters are read. */
export function StatsPage({ searchParams, tab }: Props) {
  return (
    <StatsFrame>
      <StatsHeading />
      <Suspense fallback={<StatsLoading />}>
        <StatsView searchParams={searchParams} tab={tab} />
      </Suspense>
    </StatsFrame>
  );
}

async function StatsHeading() {
  const t = await getTranslations();
  const switched = statsSwitch("radio", t);
  return (
    <>
      <ListPageHeader title={t("stats.title")} intro={t("stats.intro")} />
      <SwitchLinks label={switched.label} choices={switched.choices} />
    </>
  );
}

async function StatsView({ searchParams, tab }: Props) {
  const [t, tc, raw, shows] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    searchParams,
    listShows(),
  ]);
  const request = statsRequest(raw, shows, tab);
  if (!request.show) {
    return (
      <ShowPromptStack>
        <FilterBar
          action={request.action}
          clearsOnChange={CLEARS_ON_CHANGE}
          filters={
            <FilterPanel>
              <FilterField id="stats-show" label={t("stats.show")}>
                <ShowSelect shows={shows} picked={null} placeholder={t("stats.selectShow")} />
              </FilterField>
            </FilterPanel>
          }
        />
        <ListNote>{t("stats.pickShow")}</ListNote>
      </ShowPromptStack>
    );
  }
  const scope = await loadScope(request.show.id, request.query);
  const data = await loadStats(scope);
  const view = statsView({ tab, show: request.show, data, t, tc });
  const [together, inTurn] = view.highlights
    ? await Promise.all([
        playedTogether(scope.counted, view.pairsAmong, LISTED),
        airedInTurn(scope.counted, view.pairsAmong, LISTED),
      ])
    : [[], []];
  return (
    <StatsBody>
      <FilterBar
        action={request.action}
        clearsOnChange={CLEARS_ON_CHANGE}
        spacedRows
        filters={
          <RadioFilters
            view={view}
            data={data}
            showField={
              <FilterField id="stats-show" label={t("stats.show")}>
                <ShowSelect
                  shows={shows}
                  picked={request.show.slug}
                  placeholder={t("stats.selectShow")}
                />
              </FilterField>
            }
          />
        }
      >
        <StatsResults
          applied={
            <AppliedFilters
              show={request.show.name}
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
                  base={STATS_PATHS.played}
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
                  base={STATS_PATHS.played}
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
