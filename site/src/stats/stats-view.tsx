import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { OverviewList, OverviewListLoading } from "@/drill/overview-list";
import { FilterBar } from "@/shared/filter-bar";
import { FilterPanel } from "@/shared/filter-panel";
import { ListColumns, ListNote, ListPageHeader } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { SwitchLinks } from "@/shared/switch-links";
import { TabLinks } from "@/shared/tab-links";
import type { SearchParams } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { RadioTabs } from "@/show/radio-tabs";
import { ARTIST_TABLE, SONG_TABLE } from "@/show/table-specs";
import { AppliedFilters } from "@/stats/applied-filters";
import { FocusField } from "@/stats/focus-section";
import { LISTED } from "@/stats/highlights";
import { HighlightsTab } from "@/stats/highlights-tab";
import { airedInTurn, playedTogether } from "@/stats/queries";
import { loadScope, loadStats } from "@/stats/stats-data";
import {
  CountryPicker,
  EpisodePicker,
  FilterField,
  GenrePicker,
  SearchInput,
  ShowSelect,
  YearInput,
} from "@/stats/stats-filters";
import { STATS_PATHS, type StatsTab } from "@/stats/stats-query";
import { statsSwitch } from "@/stats/stats-switch.helpers";
import { CLEARS_ON_CHANGE, statsRequest, statsView } from "@/stats/stats-view.helpers";
import {
  CountedLine,
  DateField,
  ReleasedYears,
  ResultsHead,
  ShowPromptStack,
  StatsBody,
  StatsPageStack,
  StatsResults,
} from "@/stats/stats-view.style";

interface Props {
  searchParams: Promise<SearchParams>;
  tab: StatsTab;
}

/** The stats page's heading and Radio's tabs, with the chosen view below once the filters are read. */
export function StatsPage({ searchParams, tab }: Props) {
  return (
    <StatsPageStack>
      <StatsHeading />
      <RadioTabs open="stats" />
      <Suspense fallback={<OverviewListLoading />}>
        <StatsView searchParams={searchParams} tab={tab} />
      </Suspense>
    </StatsPageStack>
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
          <FilterPanel>
            {/* The artist and song inputs have no name and navigate on their own, so the form carries
                their picks as hidden fields. */}
            {view.keptArtist && <input type="hidden" name="artist" value={view.keptArtist} />}
            {view.keptSong && <input type="hidden" name="song" value={view.keptSong} />}
            {view.keptArtistId && <input type="hidden" name="aid" value={view.keptArtistId} />}
            {view.keptRecording && (
              <input type="hidden" name="recording" value={view.keptRecording} />
            )}
            <FilterField id="stats-show" label={t("stats.show")}>
              <ShowSelect
                shows={shows}
                picked={request.show.slug}
                placeholder={t("stats.selectShow")}
              />
            </FilterField>
            <FilterField id="stats-search" label={t("stats.search")} clear={view.searchClear}>
              <SearchInput value={data.query.search} placeholder={t("stats.searchPlaceholder")} />
            </FilterField>
            <FilterField id="stats-from" label={t("stats.from")} clear={view.fromClear}>
              <DateField
                id="stats-from"
                name="from"
                key={data.query.from}
                defaultValue={data.query.from ?? ""}
              />
            </FilterField>
            <FilterField id="stats-to" label={t("stats.to")} clear={view.toClear}>
              <DateField
                id="stats-to"
                name="to"
                key={data.query.to}
                defaultValue={data.query.to ?? ""}
              />
            </FilterField>
            {view.episodes && (
              <FilterField label={t("stats.episodes")} clear={view.episodes.clear}>
                <EpisodePicker
                  picked={data.query.episodes}
                  episodes={data.inRange}
                  summary={view.episodes.summary}
                />
              </FilterField>
            )}
            {view.countries && (
              <FilterField label={t("stats.countries")} clear={view.countries.clear}>
                <CountryPicker filter={data.query} offered={view.countries.offered} t={tc} />
              </FilterField>
            )}
            <GenrePicker
              label={t("stats.genres")}
              options={view.genres.options}
              picked={data.query.genres}
              summary={view.genres.summary}
              search={t("stats.findGenre")}
              clear={view.genres.clear}
            />
            <FilterField label={t("stats.released")} clear={view.releasedClear}>
              <ReleasedYears>
                <YearInput
                  name="rfrom"
                  value={data.query.releasedFrom}
                  placeholder={t("stats.releasedFrom")}
                  label={t("stats.releasedFromLabel")}
                />
                <YearInput
                  name="rto"
                  value={data.query.releasedTo}
                  placeholder={t("stats.releasedTo")}
                  label={t("stats.releasedToLabel")}
                />
              </ReleasedYears>
            </FilterField>
            <FocusField
              query={data.query}
              tab={tab}
              picked={view.named}
              songs={view.focusInput.songs}
              artists={view.focusInput.artists}
            />
          </FilterPanel>
        }
      >
        <StatsResults>
          <ResultsHead>
            <AppliedFilters
              show={request.show.name}
              filters={view.applied.filters}
              clearAllHref={view.applied.clearAllHref}
            />
            {view.countedLine && <CountedLine>{view.countedLine}</CountedLine>}
          </ResultsHead>
          <TabLinks label={t("stats.tabs")} tabs={view.tabs} />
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
