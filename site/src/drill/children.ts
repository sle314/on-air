import { artistSongs, getArtist } from "@/artist/queries";
import type { ChildRequest } from "@/drill/child-request";
import { getEpisode, tracklist } from "@/episode/queries";
import { approximateTime } from "@/i18n/format";
import { airingRow, type ListRow, type RowMessage, songRow, type Translate } from "@/list/rows";
import { getShowById } from "@/show/queries";
import { getSong, songEpisodes } from "@/song/queries";
import { keptSongs } from "@/stats/song-filter";

/** What an opened row shows: its children, all text formatted for the client to draw. */
export interface Children {
  rows: ListRow[];
  /** A caveat about the rows, e.g. that an incomplete episode may miss songs. */
  note?: string;
  /** What to say when there are no rows. */
  empty?: string;
}

export type ChildMessage = RowMessage | "episode.incompleteBody" | "episode.noSongs";

/** The children of a row, or null when the row (or its show) doesn't exist or has none to
 * offer. Existence is checked through the pages' own cached lookups first, so made-up ids
 * never reach the children queries. */
export async function childrenOf(
  request: ChildRequest,
  t: Translate<ChildMessage>,
): Promise<Children | null> {
  const { id, scope = {} } = request;
  const { show } = scope;
  if (show !== undefined && !(await getShowById(show))) return null;
  switch (request.kind) {
    case "artist": {
      if (!(await getArtist(id))) return null;
      const songs = keptSongs(await artistSongs(id, scope), {
        genres: scope.genres ?? [],
        releasedFrom: scope.releasedFrom ?? null,
        releasedTo: scope.releasedTo ?? null,
      });
      return { rows: songs.map((song) => songRow(song, t, { show, scope })) };
    }
    case "song": {
      const song = await getSong(id);
      if (!song) return null;
      const episodes = await songEpisodes(song.recording, scope);
      return {
        rows: episodes.map((episode) => airingRow(episode, t, { show, scope })),
      };
    }
    case "episode": {
      const episode = await getEpisode(id);
      if (!episode?.analysed) return null;
      const songs = await tracklist(id);
      return {
        rows: songs.map((song) =>
          songRow(song, t, {
            show,
            scope,
            at: t("song.appearsAt", { time: approximateTime(song.startS) }),
            key: `${song.startS}-${song.trackId}`,
          }),
        ),
        note: episode.incomplete ? t("episode.incompleteBody") : undefined,
        empty: songs.length === 0 ? t("episode.noSongs") : undefined,
      };
    }
  }
}
