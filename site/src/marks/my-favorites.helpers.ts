import type { ArtistSummary, SongWithOptionalPlays } from "@/db/sql";
import type { EpisodeWithShow } from "@/episode/queries";
import { latest } from "@/list/table";
import type { BandConcert, LiveSeries } from "@/live/queries";
import type { FavoriteTarget } from "@/marks/favorite-target";
import type { ShowWithLastAired } from "@/show/queries";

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
  shows: ShowWithLastAired[];
  episodes: EpisodeWithShow[];
  concerts: BandConcert[];
  bands: LiveSeries[];
  /** A song played only live may credit someone with no page, so it links only these. */
  artistPages: readonly string[];
}

/** A favorited artist: as aired on the radio, with its bands' latest concert when it has
 * any, else as its band, which only its concerts give a row. */
export type FavoriteArtist =
  | { kind: "artist"; artist: ArtistSummary; lastPlayed?: string }
  | { kind: "band"; band: LiveSeries };

export interface FavoriteLists {
  songs: SongWithOptionalPlays[];
  artists: FavoriteArtist[];
  shows: ShowWithLastAired[];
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

/** Newest first, those with no date last: an empty date sorts below every other. */
const newestFirst = <T>(dateOf: (item: T) => string | null | undefined) =>
  latest((item: T) => dateOf(item) ?? "");

const laterOf = (a: string | null | undefined, b: string | null | undefined) =>
  !a ? b : !b || a > b ? a : b;

/** Each kind of favorite, the most recently aired or played first and those with no date
 * last, ties in the order given. An artist lists once: as an artist when it aired on the
 * radio, else as its band. */
export function favoriteLists(refs: FavoriteRefs, found: FoundFavorites): FavoriteLists {
  const aired = new Map(found.artists.map((artist) => [artist.slug, artist]));
  const withPage = new Set(found.artistPages);
  const bands = new Map<string, LiveSeries>();
  const lastConcert = new Map<string, string>();
  // An artist with two series lists the lowest id's, as its page shows.
  for (const band of found.bands.toSorted((a, b) => a.id - b.id)) {
    if (!bands.has(band.artistSlug)) bands.set(band.artistSlug, band);
    const newest = laterOf(lastConcert.get(band.artistSlug), band.lastDate);
    if (newest) lastConcert.set(band.artistSlug, newest);
  }
  return {
    // A credit naming anyone without a page shows whole, as text.
    songs: inOrderOf(refs.songs, found.songs, (song) => song.slug)
      .map((song) =>
        song.artists.every((artist) => withPage.has(artist.slug)) ? song : { ...song, artists: [] },
      )
      .toSorted(newestFirst((song) => laterOf(song.lastAired, song.lastPlayed))),
    artists: refs.artists
      .flatMap((slug): FavoriteArtist[] => {
        const artist = aired.get(slug);
        if (artist) return [{ kind: "artist", artist, lastPlayed: lastConcert.get(slug) }];
        const band = bands.get(slug);
        return band ? [{ kind: "band", band }] : [];
      })
      .toSorted(
        newestFirst((favorite) =>
          favorite.kind === "artist"
            ? laterOf(favorite.artist.lastAired, favorite.lastPlayed)
            : favorite.band.lastDate,
        ),
      ),
    shows: inOrderOf(refs.shows, found.shows, (show) => show.slug).toSorted(
      newestFirst((show) => show.lastAired),
    ),
    episodes: inOrderOf(refs.episodes, found.episodes, (episode) => episode.id).toSorted(
      newestFirst((episode) => episode.airDate),
    ),
    concerts: inOrderOf(refs.concerts, found.concerts, (concert) => concert.id).toSorted(
      newestFirst((concert) => concert.date),
    ),
  };
}
