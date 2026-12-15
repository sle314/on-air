import { artistSongs, getArtist } from "@/db/queries/artists";
import { getEpisode, tracklist } from "@/db/queries/episodes";
import { getShowById } from "@/db/queries/shows";
import { getSong, songEpisodes } from "@/db/queries/songs";
import { approximateTime } from "@/i18n/format";
import type { ChildRequest } from "@/lib/child-request";
import { episodeRow, type ListRow, type RowMessage, songRow, type Translate } from "@/lib/rows";

/** What an opened row shows: its children, all text formatted for the client to draw. */
export interface Children {
  rows: ListRow[];
  /** A caveat about the rows, e.g. that an incomplete episode may miss songs. */
  note?: string;
  /** What to say when there are no rows. */
  empty?: string;
}

export type ChildMessage =
  RowMessage | "song.appearsAt" | "episode.incompleteBody" | "episode.noSongs";

/** The children of a row, or null when the row (or its show) doesn't exist or has none to
 * offer. Existence is checked through the pages' own cached lookups first, so made-up ids
 * never reach the children queries. */
export async function childrenOf(
  request: ChildRequest,
  t: Translate<ChildMessage>,
): Promise<Children | null> {
  const { id, show } = request;
  if (show !== undefined && !(await getShowById(show))) return null;
  const scope = show ?? null;
  switch (request.kind) {
    case "artist": {
      if (!(await getArtist(id))) return null;
      const songs = await artistSongs(id, scope);
      return { rows: songs.map((song) => songRow(song, t, { show })) };
    }
    case "song": {
      const song = await getSong(id);
      if (!song) return null;
      const episodes = await songEpisodes(song.recording, scope);
      return {
        rows: episodes.map((episode) =>
          episodeRow(episode, t, {
            show,
            at: t("song.appearsAt", { time: approximateTime(episode.firstS) }),
          }),
        ),
      };
    }
    case "episode": {
      const episode = await getEpisode(id);
      if (!episode?.analysed) return null;
      const songs = await tracklist(id);
      const { failed, clips } = episode;
      return {
        rows: songs.map((song) =>
          songRow(song, t, {
            show,
            at: t("song.appearsAt", { time: approximateTime(song.startS) }),
            key: `${song.startS}-${song.trackId}`,
          }),
        ),
        note:
          episode.incomplete && failed !== null && clips !== null
            ? t("episode.incompleteBody", { failed, clips })
            : undefined,
        empty: songs.length === 0 ? t("episode.noSongs") : undefined,
      };
    }
  }
}
