import type { SongFilter } from "@/db/scope";
import { locale } from "@/i18n/index";
import { nameKey } from "@/search/fold";
import { releaseYear } from "@/stats/highlights";
import type { ArtistStat, SongStat } from "@/stats/queries";

type Searched = Pick<SongStat, "title" | "artist" | "artists" | "label" | "genre">;

export const filtersSongs = (filter: SongFilter) =>
  filter.search !== null ||
  filter.genres.length > 0 ||
  filter.releasedFrom !== null ||
  filter.releasedTo !== null;

/** The search's words, each to be found somewhere in what a song is called and who made it,
 * however it was accented or cased: "queen live" finds Queen's live takes. */
export function searchWords(search: string | null): string[] {
  return search === null ? [] : nameKey(search).split(" ").filter(Boolean);
}

export function matchesSearch(song: Searched, words: string[]): boolean {
  if (words.length === 0) return true;
  const found = nameKey(
    [song.title, song.artist, ...song.artists.map((one) => one.name), song.label, song.genre]
      .filter(Boolean)
      .join(" "),
  );
  return words.every((word) => found.includes(word));
}

/** The songs a filter keeps; a song with no known year is left out once years are set. */
export function keptSongs<Song extends Searched & Pick<SongStat, "firstReleased">>(
  songs: Song[],
  filter: SongFilter,
): Song[] {
  if (!filtersSongs(filter)) return songs;
  const words = searchWords(filter.search);
  const genres = new Set(filter.genres);
  return songs.filter((song) => {
    if (!matchesSearch(song, words)) return false;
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
export function artistsOfSongs(songs: SongStat[], artists: ArtistStat[]): ArtistStat[] {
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
export function genresOf(songs: SongStat[]): string[] {
  const found = new Set<string>();
  for (const { genre } of songs) {
    if (genre) found.add(genre);
  }
  return [...found].sort((a, b) => a.localeCompare(b, locale));
}
