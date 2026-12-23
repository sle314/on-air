import { type ArtistSong, artistSongs, creditedArtistSlugs, getArtist } from "@/artist/queries";
import type { ChildScope, PickedSongs } from "@/db/scope";
import type { ChildRequest } from "@/drill/child-request";
import { getEpisode, tracklist } from "@/episode/queries";
import type { Translate } from "@/i18n/index";
import { airingRow, type ListRow, type RowMessage, songRow, tracklistRow } from "@/list/rows";
import { type ConcertMessage, concertSongRows } from "@/live/concert-page.helpers";
import { concertSongs, getConcert } from "@/live/queries";
import { getShowById } from "@/show/queries";
import { airedSongSlugs, getSong, songEpisodes } from "@/song/queries";
import { countedScope } from "@/stats/counted-scope";
import { keptSongs } from "@/stats/song-filter";

/** What an opened row shows: its children, all text formatted for the client to draw. */
export interface Children {
  rows: ListRow[];
  /** A caveat about the rows, e.g. that an incomplete episode may miss songs. */
  note?: string;
  /** What to say when there are no rows. */
  empty?: string;
}

export type ChildMessage =
  RowMessage | ConcertMessage | "episode.incompleteBody" | "episode.noSongs" | "concert.noSongs";

/** The children of a row, or null when the row (or its show) doesn't exist or has none to
 * offer. Existence is checked through the pages' own cached lookups first, so made-up ids
 * never reach the children queries. */
export async function childrenOf(
  request: ChildRequest,
  t: Translate<ChildMessage>,
): Promise<Children | null> {
  const { id } = request;
  const { series: show } = request.scope;
  if (show !== undefined && !(await getShowById(show))) return null;
  const scope = await countedChildScope(request.scope);
  // Only these reach the SQL; the song filters apply afterwards, so they stay out of its cache.
  const episodeScope = {
    series: scope.series,
    from: scope.from,
    to: scope.to,
    episodes: scope.episodes,
  };
  switch (request.kind) {
    case "artist": {
      if (!(await getArtist(id))) return null;
      const songs = keptSongs(await artistSongs(id, episodeScope), scope).filter((song) =>
        isPicked(song, scope),
      );
      return { rows: songs.map((song) => songRow(song, t, { show, scope })) };
    }
    case "song": {
      const song = await getSong(id);
      if (!song) return null;
      const episodes = await songEpisodes(song.recording, episodeScope);
      return {
        rows: episodes.map((episode) => airingRow(episode, t, { show, scope })),
      };
    }
    case "concert": {
      if (!(await getConcert(id))) return null;
      const [songs, songPages, artistPages] = await Promise.all([
        concertSongs(id),
        airedSongSlugs(),
        creditedArtistSlugs(),
      ]);
      return {
        rows: concertSongRows(songs, { songs: songPages, artists: artistPages }, t),
        empty: songs.length === 0 ? t("concert.noSongs") : undefined,
      };
    }
    case "episode": {
      const episode = await getEpisode(id);
      if (!episode?.analysed) return null;
      const songs = await tracklist(id);
      return {
        rows: songs.map((song) => tracklistRow(song, t, { show, scope })),
        note: episode.incomplete ? t("episode.incompleteBody") : undefined,
        empty: songs.length === 0 ? t("episode.noSongs") : undefined,
      };
    }
  }
}

const isPicked = (song: ArtistSong, { creditedWith, track }: PickedSongs) =>
  (track === undefined || song.trackId === track) &&
  (creditedWith === undefined || song.artists.some((artist) => artist.id === creditedWith));

/** The scope as the stats page counts it, so picked ids that aren't the show's episodes, and
 * ranges holding the same episodes, can't each make a cache entry of their own. */
async function countedChildScope(scope: ChildScope): Promise<ChildScope> {
  const { series, from, to, episodes } = scope;
  if (series === undefined || (from === undefined && to === undefined && episodes === undefined)) {
    return scope;
  }
  const { counted } = await countedScope(series, from, to, episodes);
  return { ...scope, from: counted.from, to: counted.to, episodes: counted.episodes };
}
