import { type ArtistSong, artistSongs, creditedArtistSlugs, getArtist } from "@/artist/queries";
import type { FormerText } from "@/countries/names";
import type { ChildScope, PickedSongs } from "@/db/scope";
import type { ChildRequest } from "@/drill/child-request";
import { getEpisode, tracklist } from "@/episode/queries";
import type { Translate } from "@/i18n/index";
import { airingRow, type ListRow, type RowMessage, songRow, tracklistRow } from "@/list/rows";
import { type ConcertMessage, concertSongRows } from "@/live/concert-page.helpers";
import { concertRow, type LiveMessage } from "@/live/live-page.helpers";
import { concertSongs, concertsPlaying, getConcert, liveSeriesById } from "@/live/queries";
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
  | RowMessage
  | ConcertMessage
  | LiveMessage
  | "episode.incompleteBody"
  | "episode.noSongs"
  | "concert.noSongs";

/** The children of a row, or null when the row (or its series) doesn't exist or has none to
 * offer. Existence is checked through the pages' own cached lookups first, so made-up ids
 * never reach the children queries. A band's series keeps a song to its concerts. */
export async function childrenOf(
  request: ChildRequest,
  t: Translate<ChildMessage>,
  tc: FormerText,
): Promise<Children | null> {
  const { id } = request;
  const { series } = request.scope;
  const show = series === undefined ? undefined : (await getShowById(series))?.id;
  const band = series === undefined || show ? undefined : await liveSeriesById(series);
  if (series !== undefined && !show && !band) return null;
  if (band)
    return request.kind === "song" ? bandSongChildren(id, band, request.scope, t, tc) : null;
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
      const concert = await getConcert(id);
      if (!concert) return null;
      const [songs, songPages, artistPages] = await Promise.all([
        concertSongs(id),
        airedSongSlugs(),
        creditedArtistSlugs(),
      ]);
      return {
        rows: concertSongRows(
          songs,
          concert.artistSlug,
          { songs: songPages, artists: artistPages },
          t,
        ),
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

/** The concerts of a band's scope where a song was played, each opening to its setlist. */
async function bandSongChildren(
  trackId: number,
  band: { id: number; artistSlug: string },
  scope: ChildScope,
  t: Translate<ChildMessage>,
  tc: FormerText,
): Promise<Children | null> {
  const concerts = await concertsPlaying(trackId, {
    series: band.id,
    from: scope.from,
    to: scope.to,
    tour: scope.tour,
  });
  // A song the band never played, or a made-up id, has nothing to open to.
  if (concerts.length === 0) return null;
  return { rows: concerts.map((concert) => concertRow(concert, band.artistSlug, t, tc)) };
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
