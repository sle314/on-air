import { releaseYear } from "@/stats/highlights";
import type { ShowArtist, ShowSong } from "@/stats/queries";

/** What a song must be to count: of one of the genres when any are named, and released
 * within the years when either end is set. */
export interface SongFilter {
  genres: string[];
  releasedFrom: number | null;
  releasedTo: number | null;
}

export const filtersSongs = (filter: SongFilter) =>
  filter.genres.length > 0 || filter.releasedFrom !== null || filter.releasedTo !== null;

/** The songs a filter keeps; a song with no known year is left out once years are set. */
export function keptSongs<Song extends Pick<ShowSong, "genre" | "firstReleased">>(
  songs: Song[],
  filter: SongFilter,
): Song[] {
  if (!filtersSongs(filter)) return songs;
  const genres = new Set(filter.genres);
  return songs.filter((song) => {
    if (genres.size > 0 && !(song.genre !== null && genres.has(song.genre))) return false;
    if (filter.releasedFrom === null && filter.releasedTo === null) return true;
    const year = releaseYear(song);
    return (
      year !== null &&
      (filter.releasedFrom === null || year >= filter.releasedFrom) &&
      (filter.releasedTo === null || year <= filter.releasedTo)
    );
  });
}

/** The artists of the kept songs, counted from those songs alone: with only jazz kept, an
 * artist's plays are their jazz plays. */
export function artistsOfSongs(songs: ShowSong[], artists: ShowArtist[]): ShowArtist[] {
  const counted = new Map<number, { plays: number; songs: number; lastAired: string }>();
  for (const song of songs) {
    for (const { id } of song.artists) {
      const sofar = counted.get(id) ?? { plays: 0, songs: 0, lastAired: "" };
      counted.set(id, {
        plays: sofar.plays + song.plays,
        songs: sofar.songs + 1,
        // ISO dates, which sort as text; Math.max would turn them into NaN.
        lastAired: [sofar.lastAired, song.lastAired].sort()[1] ?? song.lastAired,
      });
    }
  }
  return artists.flatMap((artist) => {
    const found = counted.get(artist.id);
    return found ? [{ ...artist, ...found }] : [];
  });
}

/** The genres of the songs, once each, sorted by name. */
export function genresOf(songs: ShowSong[]): string[] {
  const found = new Set<string>();
  for (const { genre } of songs) {
    if (genre) found.add(genre);
  }
  return [...found].sort((a, b) => a.localeCompare(b));
}
