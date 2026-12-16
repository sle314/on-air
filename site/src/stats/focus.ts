import { nameKey } from "@/search/fold";
import type { ShowArtist, ShowSong } from "@/stats/queries";

/** Where an artist or song stands among all of them: 1 for the most played. */
export interface Standing {
  rank: number;
  of: number;
  /** Its share of all airings counted, 0 to 1. */
  share: number;
}

export type Focus =
  | { kind: "artist"; artist: ShowArtist; songs: ShowSong[]; standing: Standing }
  | { kind: "song"; song: ShowSong; standing: Standing };

/** How a song is named in the focus field: its title and its credit. */
export const songLabel = (song: Pick<ShowSong, "title" | "artist">) =>
  `${song.title} – ${song.artist}`;

/** The artist or song the focus field names, matched as search matches names, or null. */
export function findFocus(
  text: string | null,
  songs: ShowSong[],
  artists: ShowArtist[],
): Focus | null {
  if (!text) return null;
  const key = nameKey(text);
  if (!key) return null;
  const airings = songs.reduce((sum, song) => sum + song.plays, 0);
  const artist = artists.find((found) => found.nameKey === key);
  if (artist) {
    return {
      kind: "artist",
      artist,
      songs: songs
        .filter((song) => song.artists.some((credited) => credited.id === artist.id))
        .toSorted((a, b) => b.plays - a.plays || a.title.localeCompare(b.title)),
      standing: standing(artist.plays, artists, airings),
    };
  }
  const song = songs.find((found) => nameKey(songLabel(found)) === key);
  return song ? { kind: "song", song, standing: standing(song.plays, songs, airings) } : null;
}

function standing(plays: number, all: { plays: number }[], airings: number): Standing {
  return {
    rank: 1 + all.filter((other) => other.plays > plays).length,
    of: all.length,
    share: airings > 0 ? plays / airings : 0,
  };
}
