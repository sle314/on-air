import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { artistsWithPage } from "@/artist/queries";
import { CountryPicker } from "@/countries/country-filter";
import { OverviewList } from "@/drill/overview-list";
import { BandHighlights } from "@/live/band-highlights-section";
import { bandStatsQuery, bandStatsView, keptBandData } from "@/live/band-stats.helpers";
import { pageSets } from "@/live/concert-page.helpers";
import { liveScope, liveSongRow } from "@/live/live-songs-page.helpers";
import { bandAlbums, bandSetlists, bandTours, concertList, type LiveSeries } from "@/live/queries";
import { FilterBar } from "@/shared/filter-bar";
import { FilterField } from "@/shared/filter-field";
import { FilterPanel } from "@/shared/filter-panel";
import { ListNote } from "@/shared/list-page";
import { TabLinks } from "@/shared/tab-links";
import type { SearchParams } from "@/shared/urls";
import { SONG_TABLE } from "@/show/table-specs";
import { AppliedFilters } from "@/stats/applied-filters";
import { songStats } from "@/stats/queries";
import { DateInput, FilterSelect } from "@/stats/stats-filters";
import { StatsBody, StatsResults } from "@/stats/stats-frame";

/** The song table's spec without its country filter: here countries are where concerts were. */
const PLAYED_SONGS = { ...SONG_TABLE, countriesOf: undefined };

/** A band's stats, laid out as the radio's: its filters in one panel, chips of those in use and
 * what was counted, then its highlights or, on stats pages, its most played songs. */
export async function BandStats({
  band,
  raw,
  searchParams,
  base,
  bandSlug,
  bandField,
  tabs,
}: {
  band: LiveSeries;
  raw: SearchParams;
  searchParams: Promise<SearchParams>;
  base: string;
  /** The band's slug, when the page's address names it. */
  bandSlug: string | null;
  /** The field picking the band, on a page where any band can be picked. */
  bandField?: ReactNode;
  tabs: { highlights: string; played: string; open: "highlights" | "played" } | null;
}) {
  const tours = await bandTours(band.id);
  const query = bandStatsQuery(raw, tours);
  const [t, tc, artists, concerts, plays, songs, albums] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    artistsWithPage(),
    concertList(band.id, query.tour),
    bandSetlists(band.id, query.tour),
    songStats(liveScope(band.id, query.range, query.tour)),
    bandAlbums(band.id),
  ]);
  const kept = keptBandData({ concerts, plays, songs }, query);
  const known = kept.concerts.filter((concert) => concert.songs > 0).length;
  const view = bandStatsView({
    base,
    band: bandSlug,
    query,
    tours,
    all: concerts,
    kept: kept.concerts,
    known,
    tabs,
    t,
    tc,
  });
  const scope = liveScope(band.id, query.range, query.tour);
  const sets = pageSets({ artists });
  return (
    <StatsBody>
      <FilterBar
        action={base}
        spacedRows
        filters={
          <FilterPanel>
            {bandSlug && <input type="hidden" name="band" value={bandSlug} />}
            {bandField}
            {view.tour && (
              <FilterField id="band-stats-tour" label={view.tour.label} clear={view.tour.clear}>
                <FilterSelect
                  id="band-stats-tour"
                  name="tour"
                  picked={view.tour.picked}
                  options={view.tour.options}
                  allText={view.tour.allText}
                />
              </FilterField>
            )}
            <FilterField id="band-stats-from" label={t("stats.from")} clear={view.fromClear}>
              <DateInput id="band-stats-from" name="from" value={query.range.from} />
            </FilterField>
            <FilterField id="band-stats-to" label={t("stats.to")} clear={view.toClear}>
              <DateInput id="band-stats-to" name="to" value={query.range.to} />
            </FilterField>
            {view.countries && (
              <FilterField label={t("stats.countries")} clear={view.countries.clear}>
                <CountryPicker filter={query.countries} offered={view.countries.offered} t={tc} />
              </FilterField>
            )}
          </FilterPanel>
        }
      >
        <StatsResults
          applied={
            <AppliedFilters
              show={band.name}
              filters={view.applied.filters}
              clearAllHref={view.applied.clearAllHref}
            />
          }
          counted={view.counted}
          tabs={view.tabs && <TabLinks label={view.tabs.label} tabs={view.tabs.tabs} />}
        >
          {view.emptyNote ? (
            <ListNote>{view.emptyNote}</ListNote>
          ) : tabs?.open === "played" ? (
            <OverviewList
              searchParams={searchParams}
              param="songs"
              base={tabs.played}
              rows={kept.songs}
              spec={PLAYED_SONGS}
              toRow={(song) => liveSongRow(song, band, sets, t, scope)}
              label={t("table.pagesOf", { list: t("liveStats.topSongs") })}
            />
          ) : (
            <BandHighlights
              band={band}
              plays={kept.plays}
              songs={kept.songs}
              concerts={kept.concerts}
              albums={albums}
            />
          )}
        </StatsResults>
      </FilterBar>
    </StatsBody>
  );
}
