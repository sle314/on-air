import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { namedCountries } from "@/countries/country-filter";
import { OverviewList, OverviewListLoading } from "@/drill/overview-list";
import { anyOfList } from "@/i18n/format";
import { artistRow, songRow } from "@/list/rows";
import { countriesIn, keptByCountry } from "@/list/table";
import { FilterBar } from "@/shared/filter-bar";
import { SectionHeading } from "@/shared/section-heading";
import { TabLinks } from "@/shared/tab-links";
import { Input } from "@/shared/ui/input";
import type { SearchParams } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { ARTIST_TABLE, SONG_TABLE } from "@/show/table-specs";
import { airedIn } from "@/stats/aired-in";
import { HighlightsTab } from "@/stats/highlights-tab";
import {
  artistStats,
  episodeLinks,
  playedTogether,
  scopeEpisodes,
  songStats,
} from "@/stats/queries";
import { artistsOfSongs, filtersSongs, genresOf, keptSongs } from "@/stats/song-filter";
import {
  CountryPicker,
  EpisodePicker,
  FilterField,
  GenrePicker,
  ShowSelect,
  YearInput,
} from "@/stats/stats-filters";
import {
  parseStatsQuery,
  STATS_PATHS,
  STATS_TABS,
  type StatsQuery,
  type StatsTab,
  statsHref,
} from "@/stats/stats-query";

interface Props {
  searchParams: Promise<SearchParams>;
  tab: StatsTab;
}

/** Pairs asked for, more than any list shows, as the country filter may drop some. */
const PAIRS_ASKED = 200;

/** Picked episodes belong to the show they were picked in. */
const CLEARS_ON_CHANGE = { show: ["e"] };

/** The stats page's own heading, with its tabs' content below once the filters are read. */
export function StatsPage({ searchParams, tab }: Props) {
  return (
    <div className="space-y-8">
      <StatsHeading />
      <Suspense fallback={<OverviewListLoading />}>
        <StatsView searchParams={searchParams} tab={tab} />
      </Suspense>
    </div>
  );
}

async function StatsHeading() {
  const t = await getTranslations("stats");
  return (
    <div className="space-y-2">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="max-w-prose text-muted-foreground">{t("intro")}</p>
    </div>
  );
}

export async function StatsView({ searchParams, tab }: Props) {
  const [t, tc, raw, shows] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    searchParams,
    listShows(),
  ]);
  const parsed = parseStatsQuery(raw);
  const show = shows.find((known) => known.slug === parsed.show);
  if (!show) {
    return (
      <div className="space-y-6">
        <FilterBar
          action={STATS_PATHS[tab]}
          clearsOnChange={CLEARS_ON_CHANGE}
          filters={
            <FilterField id="stats-show" label={t("stats.show")}>
              <ShowSelect shows={shows} picked={null} placeholder={t("stats.selectShow")} />
            </FilterField>
          }
        />
        <p className="text-muted-foreground">{t("stats.pickShow")}</p>
      </div>
    );
  }
  const { query, inRange, counted } = await loadScope(show.id, parsed);
  const [scopeSongs, scopeArtists, together, links] = await Promise.all([
    songStats(counted),
    artistStats(counted),
    tab === "highlights" ? playedTogether(counted, PAIRS_ASKED) : [],
    tab === "highlights" ? episodeLinks(counted) : [],
  ]);
  const countedEpisodes = query.episodes?.length ?? inRange.length;
  const songs = keptSongs(scopeSongs, query);
  const artists = filtersSongs(query) ? artistsOfSongs(songs, scopeArtists) : scopeArtists;
  const rowOptions = {
    show: show.id,
    scope: {
      ...counted,
      genres: query.genres,
      releasedFrom: query.releasedFrom,
      releasedTo: query.releasedTo,
    },
  };
  const countries = namedCountries(
    [...countriesIn(songs, SONG_TABLE), ...countriesIn(artists, ARTIST_TABLE), ...query.countries],
    tc,
  );
  return (
    <div className="space-y-8">
      <FilterBar
        action={STATS_PATHS[tab]}
        clearsOnChange={CLEARS_ON_CHANGE}
        className="space-y-3"
        filters={
          <div className="flex flex-wrap items-end gap-3">
            {/* The picked artist and song live outside this form, so they ride along here. */}
            {tab === "highlights" && query.artist && (
              <input type="hidden" name="artist" value={query.artist} />
            )}
            {tab === "highlights" && query.song && (
              <input type="hidden" name="song" value={query.song} />
            )}
            <FilterField id="stats-show" label={t("stats.show")}>
              <ShowSelect shows={shows} picked={show.slug} placeholder={t("stats.selectShow")} />
            </FilterField>
            <FilterField
              id="stats-from"
              label={t("stats.from")}
              clear={
                query.from
                  ? { href: statsHref({ ...query, from: null }, tab), label: t("stats.clear.from") }
                  : undefined
              }
            >
              <Input
                id="stats-from"
                type="date"
                name="from"
                key={query.from}
                defaultValue={query.from ?? ""}
                className="w-36"
              />
            </FilterField>
            <FilterField
              id="stats-to"
              label={t("stats.to")}
              clear={
                query.to
                  ? { href: statsHref({ ...query, to: null }, tab), label: t("stats.clear.to") }
                  : undefined
              }
            >
              <Input
                id="stats-to"
                type="date"
                name="to"
                key={query.to}
                defaultValue={query.to ?? ""}
                className="w-36"
              />
            </FilterField>
            {inRange.length > 0 && (
              <FilterField
                label={t("stats.episodes")}
                clear={
                  query.episodes
                    ? {
                        href: statsHref({ ...query, episodes: null }, tab),
                        label: t("stats.clear.episodes"),
                      }
                    : undefined
                }
              >
                <EpisodePicker
                  picked={query.episodes}
                  episodes={inRange}
                  summary={
                    query.episodes
                      ? t("stats.pickedEpisodes", { count: query.episodes.length })
                      : t("stats.allEpisodes", { count: inRange.length })
                  }
                />
              </FilterField>
            )}
            {(countries.length > 0 || query.countries.length > 0) && (
              <FilterField
                label={t("stats.countries")}
                clear={
                  query.countries.length > 0
                    ? {
                        href: statsHref({ ...query, countries: [], except: false }, tab),
                        label: t("stats.clear.countries"),
                      }
                    : undefined
                }
              >
                <CountryPicker filter={query} offered={countries} t={tc} />
              </FilterField>
            )}
            <GenrePicker
              label={t("stats.genres")}
              options={genresOf(scopeSongs)}
              picked={query.genres}
              summary={
                query.genres.length === 0
                  ? t("stats.anyGenre")
                  : query.genres.length <= 2
                    ? anyOfList(query.genres)
                    : t("stats.genresPicked", { count: query.genres.length })
              }
              search={t("stats.findGenre")}
              clear={{
                href: statsHref({ ...query, genres: [] }, tab),
                label: t("stats.clear.genres"),
              }}
            />
            <FilterField
              label={t("stats.released")}
              clear={
                query.releasedFrom !== null || query.releasedTo !== null
                  ? {
                      href: statsHref({ ...query, releasedFrom: null, releasedTo: null }, tab),
                      label: t("stats.clear.released"),
                    }
                  : undefined
              }
            >
              <span className="flex gap-1.5">
                <YearInput
                  name="rfrom"
                  value={query.releasedFrom}
                  placeholder={t("stats.releasedFrom")}
                  label={t("stats.releasedFromLabel")}
                />
                <YearInput
                  name="rto"
                  value={query.releasedTo}
                  placeholder={t("stats.releasedTo")}
                  label={t("stats.releasedToLabel")}
                />
              </span>
            </FilterField>
          </div>
        }
      >
        <div className="space-y-8">
          <p className="text-sm text-muted-foreground">
            {query.episodes
              ? t("stats.picked", { count: countedEpisodes })
              : t("stats.counted", { count: countedEpisodes })}
            {query.episodes && (
              <>
                {" · "}
                <Link
                  href={statsHref({ ...query, episodes: null }, tab)}
                  className="underline hover:text-foreground"
                >
                  {t("stats.clearPicks")}
                </Link>
              </>
            )}
          </p>
          <TabLinks
            label={t("stats.tabs")}
            tabs={STATS_TABS.map((each) => ({
              href: statsHref(query, each),
              text: t(`stats.tab.${each}`),
              current: each === tab,
            }))}
          />
          {songs.length === 0 ? (
            <p className="text-muted-foreground">{t("stats.noSongs")}</p>
          ) : tab === "highlights" ? (
            <HighlightsTab
              query={query}
              scope={counted}
              songs={keptByCountry(songs, query, SONG_TABLE)}
              artistSongs={songs}
              artists={keptByCountry(artists, query, ARTIST_TABLE)}
              together={together}
              episodes={countedEpisodes}
              aired={airedIn(links, inRange)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
              <section>
                <SectionHeading>{t("show.topSongs")}</SectionHeading>
                <OverviewList
                  searchParams={searchParams}
                  param="songs"
                  base={STATS_PATHS.played}
                  rows={songs}
                  spec={SONG_TABLE}
                  toRow={(song) => songRow(song, t, rowOptions)}
                  label={t("table.pagesOf", { list: t("show.topSongs") })}
                />
              </section>
              <section>
                <SectionHeading>{t("show.topArtists")}</SectionHeading>
                <OverviewList
                  searchParams={searchParams}
                  param="artists"
                  base={STATS_PATHS.played}
                  rows={artists}
                  spec={ARTIST_TABLE}
                  toRow={(artist) => artistRow(artist, t, rowOptions)}
                  label={t("table.pagesOf", { list: t("show.topArtists") })}
                />
              </section>
            </div>
          )}
        </div>
      </FilterBar>
    </div>
  );
}

/** The analysed episodes in the query's range, and the scope its stats count. Picks a since
 * changed range left out are dropped, so what's counted and what the picker says agree; with
 * none left, the whole range counts. */
async function loadScope(show: number, query: StatsQuery) {
  const range = { show, from: query.from ?? undefined, to: query.to ?? undefined };
  const inRange = await scopeEpisodes(range);
  const inRangeIds = new Set(inRange.map((episode) => episode.id));
  const stillPicked = query.episodes?.filter((id) => inRangeIds.has(id)) ?? [];
  const episodes = stillPicked.length > 0 ? stillPicked : null;
  return {
    query: { ...query, episodes },
    inRange,
    counted: episodes ? { ...range, episodes } : range,
  };
}
