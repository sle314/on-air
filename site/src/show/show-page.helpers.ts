import { ANY_SONG, type StatsScope } from "@/db/scope";
import type { EpisodeSummary } from "@/episode/queries";
import type { Translate } from "@/i18n/index";
import { artistRow, episodeRow, type RowMessage, songRow } from "@/list/rows";
import { countriesIn } from "@/list/table";
import { ANY_DATE, type DateRange, withinRange } from "@/shared/date-range";
import { showPath, showSectionPath } from "@/shared/urls";
import type { ShowSummary } from "@/show/queries";
import { ARTIST_TABLE, SONG_TABLE } from "@/show/table-specs";
import type { ArtistStat, SongStat } from "@/stats/queries";

type ShowPageText = Translate<
  | RowMessage
  | "show.notAnalysed"
  | "show.noSongs"
  | "show.noArtists"
  | "table.pagesOf"
  | "show.topSongs"
  | "show.topArtists"
  | "show.latestEpisodes"
  | "episodes.empty"
  | "table.byArtist"
  | "table.byName"
  | `table.sorts.${"plays" | "recent" | "title" | "artist" | "name" | "newest" | "oldest"}`
>;

/** Why a show's list is empty: nothing analysed yet, or nothing of that kind found. */
const nothingPlayed = (
  show: ShowSummary,
  none: "show.noSongs" | "show.noArtists",
  t: ShowPageText,
) => (show.analysed === 0 ? t("show.notAnalysed") : t(none));

/** The scope a show's opened rows keep to: its episodes aired within the range. */
const showScope = (show: number, range: DateRange): StatsScope => ({
  series: show,
  ...(range.from ? { from: range.from } : {}),
  ...(range.to ? { to: range.to } : {}),
});

/** Rows for a show's lists, which needn't name the show; opened, they keep to the range. */
const showRows = (show: ShowSummary, t: ShowPageText, range: DateRange = ANY_DATE) => {
  const scope = { ...showScope(show.id, range), ...ANY_SONG };
  return {
    songRow: (song: SongStat) => songRow(song, t, { show: show.id, scope }),
    artistRow: (artist: ArtistStat) => artistRow(artist, t, { show: show.id, scope }),
    episodeRow: (episode: EpisodeSummary) =>
      episodeRow(episode, t, { show: show.id, showName: show.name }),
  };
};

export function showPageView({
  show,
  songs,
  artists,
  episodes,
  t,
}: {
  show: ShowSummary;
  songs: SongStat[];
  artists: ArtistStat[];
  episodes: EpisodeSummary[];
  t: ShowPageText;
}) {
  return {
    base: showPath(show.slug),
    songsEmptyNote: songs.length === 0 ? nothingPlayed(show, "show.noSongs", t) : null,
    offered: [...countriesIn(songs, SONG_TABLE), ...countriesIn(artists, ARTIST_TABLE)],
    allSongsHref: showSectionPath(show.slug, "songs"),
    allArtistsHref: showSectionPath(show.slug, "artists"),
    allEpisodesHref: showSectionPath(show.slug, "episodes"),
    noEpisodes: episodes.length === 0,
    songsPagesLabel: t("table.pagesOf", { list: t("show.topSongs") }),
    artistsPagesLabel: t("table.pagesOf", { list: t("show.topArtists") }),
    episodesPagesLabel: t("table.pagesOf", { list: t("show.latestEpisodes") }),
    ...showRows(show, t),
  };
}

export function showSongsPageView(show: ShowSummary, t: ShowPageText) {
  return {
    base: showSectionPath(show.slug, "songs"),
    toRow: (song: SongStat, range: DateRange) => showRows(show, t, range).songRow(song),
    emptyText: nothingPlayed(show, "show.noSongs", t),
    sortLabels: {
      plays: t("table.sorts.plays"),
      recent: t("table.sorts.recent"),
      title: t("table.sorts.title"),
      artist: t("table.sorts.artist"),
    },
    letterLabel: t("table.byArtist"),
  };
}

export function showArtistsPageView(show: ShowSummary, t: ShowPageText) {
  return {
    base: showSectionPath(show.slug, "artists"),
    toRow: (artist: ArtistStat, range: DateRange) => showRows(show, t, range).artistRow(artist),
    emptyText: nothingPlayed(show, "show.noArtists", t),
    sortLabels: {
      plays: t("table.sorts.plays"),
      recent: t("table.sorts.recent"),
      name: t("table.sorts.name"),
    },
    letterLabel: t("table.byName"),
  };
}

export function showEpisodesPageView(show: ShowSummary, t: ShowPageText) {
  return {
    base: showSectionPath(show.slug, "episodes"),
    toRow: showRows(show, t).episodeRow,
    emptyText: t("episodes.empty"),
    sortLabels: { newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") },
    narrow: (episodes: EpisodeSummary[], range: DateRange) =>
      episodes.filter((episode) => withinRange(episode.airDate, range)),
  };
}
