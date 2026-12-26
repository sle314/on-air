import { type CountryText, namedCountries } from "@/countries/names";
import { ANY_SONG, type PickedSongs } from "@/db/scope";
import { anyOfList } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { artistRow, type RowMessage, songRow } from "@/list/rows";
import { countriesIn } from "@/list/table";
import type { SearchParams } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";
import { ARTIST_TABLE, SONG_TABLE } from "@/show/table-specs";
import { type AppliedMessage, appliedFilters } from "@/stats/applied-filters.helpers";
import { findPicked, type Picked, songsBy } from "@/stats/focus";
import { highlightsInput } from "@/stats/highlights-input";
import { panelBase } from "@/stats/panel-request";
import type { ArtistStat, SongStat } from "@/stats/queries";
import { artistsOfSongs, filtersSongs, genresOf, keptSongs } from "@/stats/song-filter";
import type { StatsData } from "@/stats/stats-data";
import {
  parseStatsQuery,
  STATS_PATHS,
  STATS_TABS,
  type StatsHref,
  type StatsTab,
  statsHref,
} from "@/stats/stats-query";

/** Picked episodes, artist and song belong to the show they were picked in. */
export const CLEARS_ON_CHANGE = { show: ["e", "artist", "song"] };

type StatsText = Translate<
  | RowMessage
  | `stats.clear.${"from" | "to" | "episodes" | "countries" | "genres" | "released" | "search"}`
  | AppliedMessage
  | "stats.pickedEpisodes"
  | "stats.allEpisodes"
  | "stats.everyEpisode"
  | "stats.anyGenre"
  | "stats.genresPicked"
  | "stats.picked"
  | "stats.counted"
  | "stats.noEpisodes"
  | "stats.noSongs"
  | "stats.pickLeftOut"
  | `stats.tab.${StatsTab}`
  | "table.pagesOf"
  | "show.topSongs"
  | "show.topArtists"
>;

/** The most played lists narrowed to a picked song, or to a picked artist's songs, with the
 * artists credited on what is left counted from those songs alone, of the songs the other
 * filters keep; empty when a field names something that didn't air, as its note says. */
export function playedLists(songs: SongStat[], artists: ArtistStat[], picked: Picked) {
  const kept =
    picked.unknown.artist || picked.unknown.song
      ? []
      : picked.song
        ? songs.filter((song) => song.recording === picked.song?.recording)
        : picked.artist
          ? songsBy(picked.artist, songs)
          : null;
  return kept ? { songs: kept, artists: artistsOfSongs(kept, artists) } : { songs, artists };
}

function pickedSongs({ song, artist }: Picked): PickedSongs {
  if (song) return { track: song.trackId };
  return artist ? { creditedWith: artist.id } : {};
}

export function statsRequest(raw: SearchParams, shows: ShowSummary[], tab: StatsTab) {
  const query = parseStatsQuery(raw);
  return {
    query,
    show: shows.find((known) => known.slug === query.show) ?? null,
    action: STATS_PATHS[tab],
  };
}

export function statsView({
  tab,
  show,
  data,
  t,
  tc,
  hrefOf = (changed) => statsHref(changed, tab),
}: {
  tab: StatsTab;
  show: ShowSummary;
  data: StatsData;
  t: StatsText;
  tc: CountryText;
  /** Where the filters' clear and remove links go; the stats tab by default. */
  hrefOf?: StatsHref;
}) {
  const { query, inRange, countedEpisodes, scopeSongs, scopeArtists, songs, artists } = data;
  const without = (cleared: Partial<typeof query>) => hrefOf({ ...query, ...cleared });
  const countries = namedCountries(
    [...countriesIn(songs, SONG_TABLE), ...countriesIn(artists, ARTIST_TABLE), ...query.countries],
    tc,
  );
  const ranged = Boolean(query.from || query.to);
  const input = highlightsInput(data);
  // Looked up among every song that aired, before the song and country filters, so a pick they
  // leave out empties the lists under their notes instead of being called missing.
  const named = findPicked(query.artist, query.song, scopeSongs, scopeArtists, query);
  const rowOptions = {
    show: show.id,
    scope: {
      ...data.counted,
      search: query.search,
      genres: query.genres,
      releasedFrom: query.releasedFrom,
      releasedTo: query.releasedTo,
      ...pickedSongs(named),
    },
  };
  const emptyNote =
    inRange.length === 0
      ? t("stats.noEpisodes", { range: ranged ? "set" : "unset" })
      : songs.length === 0
        ? t("stats.noSongs")
        : // A pick the filters leave out has no highlights of its own, and shouldn't show everyone's.
          tab === "highlights" && named.focus !== null && input.picked.focus === null
          ? t("stats.pickLeftOut")
          : null;
  return {
    keptArtist: query.artist,
    keptSong: query.song,
    keptArtistId: query.artist && query.artistId ? String(query.artistId) : null,
    keptRecording: query.song ? query.recording : null,
    focusInput: input,
    // The fields name, and note as missing, what Most played finds, before the country filter.
    named,
    played: playedLists(songs, artists, named),
    filtersKey: panelBase(query),
    fromClear: query.from
      ? { href: without({ from: null }), label: t("stats.clear.from") }
      : undefined,
    toClear: query.to ? { href: without({ to: null }), label: t("stats.clear.to") } : undefined,
    episodes:
      inRange.length > 0
        ? {
            clear: query.episodes
              ? { href: without({ episodes: null }), label: t("stats.clear.episodes") }
              : undefined,
            summary: query.episodes
              ? t("stats.pickedEpisodes", { count: query.episodes.length })
              : ranged
                ? t("stats.allEpisodes", { count: inRange.length })
                : t("stats.everyEpisode", { count: inRange.length }),
          }
        : null,
    countries:
      countries.length > 0 || query.countries.length > 0
        ? {
            offered: countries,
            clear:
              query.countries.length > 0
                ? {
                    href: without({ countries: [], except: false }),
                    label: t("stats.clear.countries"),
                  }
                : undefined,
          }
        : null,
    genres: {
      // Narrowed by the search alone, so ticking one genre doesn't hide the others.
      options: genresOf(keptSongs(scopeSongs, { ...ANY_SONG, search: query.search })),
      summary:
        query.genres.length === 0
          ? t("stats.anyGenre")
          : query.genres.length <= 2
            ? anyOfList(query.genres)
            : t("stats.genresPicked", { count: query.genres.length }),
      clear: { href: without({ genres: [] }), label: t("stats.clear.genres") },
    },
    searchClear: query.search
      ? { href: without({ search: null }), label: t("stats.clear.search") }
      : undefined,
    releasedClear:
      query.releasedFrom !== null || query.releasedTo !== null
        ? {
            href: without({ releasedFrom: null, releasedTo: null }),
            label: t("stats.clear.released"),
          }
        : undefined,
    applied: appliedFilters(query, hrefOf, named, t, tc),
    focusHref: without({ artist: null, song: null }),
    countedLine:
      inRange.length > 0
        ? query.episodes
          ? t("stats.picked", { count: countedEpisodes })
          : t("stats.counted", { count: countedEpisodes })
        : null,
    tabs: STATS_TABS.map((each) => ({
      href: statsHref(query, each),
      text: t(`stats.tab.${each}`),
      current: each === tab,
    })),
    emptyNote,
    highlights: emptyNote === null && tab === "highlights" ? input : null,
    // Unfiltered, every song of the scope pairs, so the query needs no list to keep.
    // A picked song's neighbours count every country, as its own songs do.
    focusAmong: filtersSongs(query) ? input.artistSongs.map((song) => song.recording) : null,
    pairsAmong:
      filtersSongs(query) || query.countries.length > 0
        ? input.songs.map((song) => song.recording)
        : null,
    songsPagesLabel: t("table.pagesOf", { list: t("show.topSongs") }),
    artistsPagesLabel: t("table.pagesOf", { list: t("show.topArtists") }),
    songRow: (song: SongStat) => songRow(song, t, rowOptions),
    artistRow: (artist: ArtistStat) => artistRow(artist, t, rowOptions),
  };
}
