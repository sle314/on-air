import type { ArtistSummary, SongWithPlays } from "@/db/sql";
import type { EpisodeWithShow } from "@/episode/queries";
import type { LiveSeries } from "@/live/queries";
import type { FavoriteTarget } from "@/marks/action-input";
import type { ShowSummary } from "@/show/queries";

/** What a visitor's favorites name, by kind, each in the order given. */
export interface FavoriteRefs {
  songs: string[];
  artists: string[];
  shows: string[];
  episodes: number[];
}

export function favoriteRefs(targets: readonly FavoriteTarget[]): FavoriteRefs {
  const refs: FavoriteRefs = { songs: [], artists: [], shows: [], episodes: [] };
  for (const target of targets) {
    switch (target.kind) {
      case "song":
        refs.songs.push(target.ref);
        break;
      case "artist":
        refs.artists.push(target.ref);
        break;
      case "show":
        refs.shows.push(target.ref);
        break;
      case "episode":
        refs.episodes.push(target.ref);
        break;
      default:
        target satisfies never;
    }
  }
  return refs;
}

/** What the site found for a visitor's favorites, in any order, and every band. */
export interface FoundFavorites {
  songs: SongWithPlays[];
  artists: ArtistSummary[];
  shows: ShowSummary[];
  episodes: EpisodeWithShow[];
  bands: LiveSeries[];
}

export interface FavoriteLists {
  songs: SongWithPlays[];
  artists: ArtistSummary[];
  /** Favorited artists never aired on the radio, which only their concerts give a row. */
  bands: LiveSeries[];
  shows: ShowSummary[];
  episodes: EpisodeWithShow[];
}

/** The first item each key names, in the keys' order; a key naming none is left out. */
function inOrderOf<K, T>(keys: readonly K[], items: readonly T[], keyOf: (item: T) => K): T[] {
  const byKey = new Map<K, T>();
  for (const item of items) {
    const key = keyOf(item);
    if (!byKey.has(key)) byKey.set(key, item);
  }
  return keys.flatMap((key) => {
    const item = byKey.get(key);
    return item === undefined ? [] : [item];
  });
}

/** Each kind of favorite, newest first. An artist lists once: as an artist when it aired on
 * the radio, else as its band. */
export function favoriteLists(refs: FavoriteRefs, found: FoundFavorites): FavoriteLists {
  const aired = new Set(found.artists.map((artist) => artist.slug));
  // An artist with two series lists the lowest id's, as its page shows.
  const firstBands = found.bands.toSorted((a, b) => a.id - b.id);
  return {
    songs: inOrderOf(refs.songs, found.songs, (song) => song.slug),
    artists: inOrderOf(refs.artists, found.artists, (artist) => artist.slug),
    bands: inOrderOf(
      refs.artists.filter((slug) => !aired.has(slug)),
      firstBands,
      (band) => band.artistSlug,
    ),
    shows: inOrderOf(refs.shows, found.shows, (show) => show.slug),
    episodes: inOrderOf(refs.episodes, found.episodes, (episode) => episode.id),
  };
}
