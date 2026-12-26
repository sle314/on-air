import { nameKey } from "@/search/fold";
import { airingsOf } from "@/shared/count";
import { byPlays } from "@/stats/highlights";
import type { ArtistStat, SongStat } from "@/stats/queries";

/** Where an artist or song stands among all of them: 1 for the most played. */
export interface Standing {
  rank: number;
  of: number;
  /** Its share of all airings counted, 0 to 1. */
  share: number;
}

export type Focus =
  | { kind: "artist"; artist: ArtistStat; songs: SongStat[]; standing: Standing }
  | { kind: "song"; song: SongStat; standing: Standing };

/** How a song is named in the song field: its title, then its credit. */
export const songLabel = (song: Pick<SongStat, "title" | "artist">) =>
  `${song.title} – ${song.artist}`;

/** What the artist and song fields name, matched as search matches names. */
export interface Picked {
  artist: ArtistStat | null;
  song: SongStat | null;
  /** The highlights to show: the song's when one is picked, else the artist's. */
  focus: Focus | null;
  /** A field named something that didn't air. */
  unknown: { artist: boolean; song: boolean };
}

/** Which of several namesakes a link meant: an artist by id, a song by recording. */
export interface PickedIds {
  artistId?: number | null;
  recording?: string | null;
}

export function findPicked(
  artistText: string | null,
  songText: string | null,
  songs: SongStat[],
  artists: ArtistStat[],
  ids: PickedIds = {},
): Picked {
  const airings = airingsOf(songs);
  const artistKey = artistText ? nameKey(artistText) : "";
  const named = artists.filter((found) => found.nameKey === artistKey);
  const artist = artistKey
    ? (named.find((found) => found.id === ids.artistId) ?? named[0] ?? null)
    : null;
  const songKey = songText ? nameKey(songText) : "";
  const song = songKey ? findSong(songKey, artist, songs, ids.recording) : null;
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

/** The song named "Title – Artist", or else by its title alone: the picked artist's, then the
 * most played. */
function findSong(
  key: string,
  artist: ArtistStat | null,
  songs: SongStat[],
  recording: string | null | undefined,
): SongStat | null {
  const labelled = songs.filter((found) => nameKey(songLabel(found)) === key);
  const meant = labelled.find((found) => found.recording === recording) ?? labelled[0];
  if (meant) return meant;
  const titled = songs.filter((found) => nameKey(found.title) === key).toSorted(byPlays);
  const theirs = artist ? titled.find((found) => credits(found, artist)) : undefined;
  return theirs ?? titled[0] ?? null;
}

const credits = (song: SongStat, artist: ArtistStat) =>
  song.artists.some((credited) => credited.id === artist.id);

/** The songs crediting `artist`. */
export const songsBy = (artist: ArtistStat, songs: SongStat[]) =>
  songs.filter((song) => credits(song, artist));

/** Each artist's songs, most played first, by artist id: `songsBy` for every artist at once. */
export function songsByArtist(songs: SongStat[]): ReadonlyMap<number, SongStat[]> {
  const found = new Map<number, SongStat[]>();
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
