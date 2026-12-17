import { nameKey } from "@/search/fold";
import { airingsOf, byPlays } from "@/stats/highlights";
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

/** How a song is named in the song field: its title, then its credit. */
export const songLabel = (song: Pick<ShowSong, "title" | "artist">) =>
  `${song.title} – ${song.artist}`;

/** What the artist and song fields name, matched as search matches names. */
export interface Picked {
  artist: ShowArtist | null;
  song: ShowSong | null;
  /** The highlights to show: the song's when one is picked, else the artist's. */
  focus: Focus | null;
  /** A field named something that didn't air. */
  unknown: { artist: boolean; song: boolean };
}

export function findPicked(
  artistText: string | null,
  songText: string | null,
  songs: ShowSong[],
  artists: ShowArtist[],
): Picked {
  const airings = airingsOf(songs);
  const songKey = songText ? nameKey(songText) : "";
  const song = songKey
    ? (songs.find((found) => nameKey(songLabel(found)) === songKey) ?? null)
    : null;
  const artistKey = artistText ? nameKey(artistText) : "";
  const artist = artistKey ? (artists.find((found) => found.nameKey === artistKey) ?? null) : null;
  const focus: Focus | null = song
    ? { kind: "song", song, standing: standing(song.plays, songs, airings) }
    : artist
      ? {
          kind: "artist",
          artist,
          songs: songsBy(artist, songs).toSorted(byPlays),
          standing: standing(artist.plays, artists, airings),
        }
      : null;
  return {
    artist,
    song,
    focus,
    unknown: {
      artist: Boolean(artistKey) && artist === null,
      song: Boolean(songKey) && song === null,
    },
  };
}

/** The songs crediting `artist`. */
export const songsBy = (artist: ShowArtist, songs: ShowSong[]) =>
  songs.filter((song) => song.artists.some((credited) => credited.id === artist.id));

/** Each artist's songs, most played first, by artist id: `songsBy` for every artist at once. */
export function songsByArtist(songs: ShowSong[]): ReadonlyMap<number, ShowSong[]> {
  const found = new Map<number, ShowSong[]>();
  for (const song of songs.toSorted(byPlays)) {
    for (const artist of song.artists) {
      const theirs = found.get(artist.id) ?? [];
      theirs.push(song);
      found.set(artist.id, theirs);
    }
  }
  return found;
}

function standing(plays: number, all: { plays: number }[], airings: number): Standing {
  return {
    rank: 1 + all.filter((other) => other.plays > plays).length,
    of: all.length,
    share: airings > 0 ? plays / airings : 0,
  };
}
