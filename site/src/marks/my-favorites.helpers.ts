import type { ArtistSummary, SongWithOptionalPlays } from "@/db/sql";
import type { EpisodeWithShow } from "@/episode/queries";
import type { BandConcert, LiveSeries } from "@/live/queries";
import type { FavoriteTarget } from "@/marks/favorite-target";
import type { ShowSummary } from "@/show/queries";

/** What a visitor's favorites name, by kind, each in the order given. */
export interface FavoriteRefs {
  songs: string[];
  artists: string[];
  shows: string[];
  episodes: number[];
  concerts: number[];
}

export function favoriteRefs(targets: readonly FavoriteTarget[]): FavoriteRefs {
  const refs: FavoriteRefs = { songs: [], artists: [], shows: [], episodes: [], concerts: [] };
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
      case "concert":
        refs.concerts.push(target.ref);
        break;
      default:
        target satisfies never;
    }
  }
  return refs;
}

/** What the site found for a visitor's favorites, in any order, and every band and concert. */
export interface FoundFavorites {
  songs: SongWithOptionalPlays[];
  artists: ArtistSummary[];
  shows: ShowSummary[];
  episodes: EpisodeWithShow[];
  concerts: BandConcert[];
  bands: LiveSeries[];
  /** A song played only live may credit someone with no page, so it links only these. */
  artistPages: readonly string[];
}

/** A favorited artist: as aired on the radio, else as its band, which only its concerts
 * give a row. */
export type FavoriteArtist =
  { kind: "artist"; artist: ArtistSummary } | { kind: "band"; band: LiveSeries };

export interface FavoriteLists {
  songs: SongWithOptionalPlays[];
  artists: FavoriteArtist[];
  shows: ShowSummary[];
  episodes: EpisodeWithShow[];
  concerts: BandConcert[];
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
  const aired = new Map(found.artists.map((artist) => [artist.slug, artist]));
  const withPage = new Set(found.artistPages);
  const bands = new Map<string, LiveSeries>();
  // An artist with two series lists the lowest id's, as its page shows.
  for (const band of found.bands.toSorted((a, b) => a.id - b.id)) {
    if (!bands.has(band.artistSlug)) bands.set(band.artistSlug, band);
  }
  return {
    // Then its whole credit shows as text.
    songs: inOrderOf(refs.songs, found.songs, (song) => song.slug).map((song) =>
      song.artists.every((artist) => withPage.has(artist.slug)) ? song : { ...song, artists: [] },
    ),
    artists: refs.artists.flatMap((slug): FavoriteArtist[] => {
      const artist = aired.get(slug);
      if (artist) return [{ kind: "artist", artist }];
      const band = bands.get(slug);
      return band ? [{ kind: "band", band }] : [];
    }),
    shows: inOrderOf(refs.shows, found.shows, (show) => show.slug),
    episodes: inOrderOf(refs.episodes, found.episodes, (episode) => episode.id),
    concerts: inOrderOf(refs.concerts, found.concerts, (concert) => concert.id),
  };
}
