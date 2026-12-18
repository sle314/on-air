import type { EpisodeSummary } from "@/episode/queries";
import type { Translate } from "@/i18n/index";
import { artistRow, episodeRow, type RowMessage, songRow } from "@/list/rows";
import { countriesIn } from "@/list/table";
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
>;

/** Why a show's list is empty: nothing analysed yet, or nothing of that kind found. */
const nothingPlayed = (
  show: ShowSummary,
  none: "show.noSongs" | "show.noArtists",
  t: ShowPageText,
) => (show.analysed === 0 ? t("show.notAnalysed") : t(none));

/** Rows for a show's lists, which needn't name the show. */
const showRows = (show: ShowSummary, t: ShowPageText) => ({
  songRow: (song: SongStat) => songRow(song, t, { show: show.id }),
  artistRow: (artist: ArtistStat) => artistRow(artist, t, { show: show.id }),
  episodeRow: (episode: EpisodeSummary) =>
    episodeRow(episode, t, { show: show.id, showName: show.name }),
});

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
    toRow: showRows(show, t).songRow,
    emptyText: nothingPlayed(show, "show.noSongs", t),
  };
}

export function showArtistsPageView(show: ShowSummary, t: ShowPageText) {
  return {
    base: showSectionPath(show.slug, "artists"),
    toRow: showRows(show, t).artistRow,
    emptyText: nothingPlayed(show, "show.noArtists", t),
  };
}

export function showEpisodesPageView(show: ShowSummary, t: ShowPageText) {
  return {
    base: showSectionPath(show.slug, "episodes"),
    toRow: showRows(show, t).episodeRow,
  };
}
