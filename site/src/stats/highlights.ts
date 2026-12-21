import { locale } from "@/i18n/index";
import type { ArtistStat, SongPair, SongStat } from "@/stats/queries";

/** The most entries a highlight lists, all in a box that scrolls. */
export const LISTED = 100;

/** How many songs a decade's bar lists; a picked artist's bar lists all of theirs. */
export const DECADE_SONGS = 10;

/** An artist needs this many plays before plays per song says anything about them. */
const FAVOURITE_PLAYS = 3;

export interface Share {
  /** The value shared, as songs hold it: a country's code, a genre, a label. */
  key: string;
  name: string;
  plays: number;
  /** Of all airings counted, 0 to 1. */
  share: number;
}

export interface Decade {
  /** Its first year: 1980 for the eighties. */
  start: number;
  plays: number;
}

export interface Totals {
  airings: number;
  songs: number;
  artists: number;
  airedOnce: number;
  artistsOnce: number;
  countries: number;
  /** The oldest and newest release years, when any song has one. */
  released: { first: number; last: number } | null;
}

export function totals(songs: SongStat[], artists: ArtistStat[]): Totals {
  return {
    airings: airingsOf(songs),
    songs: songs.length,
    artists: artists.length,
    airedOnce: songs.filter((song) => song.plays === 1).length,
    artistsOnce: artists.filter((artist) => artist.plays === 1).length,
    countries: new Set(songs.flatMap((song) => song.countries)).size,
    released: yearSpan(songs),
  };
}

/** Artists aired often from only a few songs: the most plays per song first. */
export function favourites(artists: ArtistStat[]): ArtistStat[] {
  return artists
    .filter((artist) => artist.plays >= FAVOURITE_PLAYS && artist.plays > artist.songs)
    .toSorted(
      (a, b) =>
        b.plays / b.songs - a.plays / a.songs ||
        b.plays - a.plays ||
        a.name.localeCompare(b.name, locale),
    )
    .slice(0, LISTED);
}

/** Artists with the most different songs aired. */
export function catalogues(artists: ArtistStat[]): ArtistStat[] {
  return artists
    .filter((artist) => artist.songs > 1)
    .toSorted(
      (a, b) => b.songs - a.songs || b.plays - a.plays || a.name.localeCompare(b.name, locale),
    )
    .slice(0, LISTED);
}

/** Artists aired often who have been away the longest: the earliest last airing first, of
 * those not heard on the scope's latest day. */
export function missing(artists: ArtistStat[], latest: string): ArtistStat[] {
  return artists
    .filter((artist) => artist.plays >= FAVOURITE_PLAYS && artist.lastAired < latest)
    .toSorted(
      (a, b) =>
        a.lastAired.localeCompare(b.lastAired) ||
        b.plays - a.plays ||
        a.name.localeCompare(b.name, locale),
    )
    .slice(0, LISTED);
}

export interface ArtistCount {
  artist: ArtistStat;
  count: number;
}

/** Artists with the most songs aired only once, of those with more than one. */
export function heardOnce(artists: ArtistStat[], songs: SongStat[]): ArtistCount[] {
  const once = new Map<number, number>();
  for (const song of songs) {
    if (song.plays !== 1) continue;
    for (const { id } of song.artists) once.set(id, (once.get(id) ?? 0) + 1);
  }
  return artists
    .flatMap((artist) => {
      const count = once.get(artist.id) ?? 0;
      return count > 1 ? [{ artist, count }] : [];
    })
    .toSorted(
      (a, b) =>
        b.count - a.count ||
        b.artist.plays - a.artist.plays ||
        a.artist.name.localeCompare(b.artist.name, locale),
    )
    .slice(0, LISTED);
}

/** Songs aired again after the longest stretch between their first and last airing. */
export function evergreens(songs: SongStat[]): SongStat[] {
  return songs
    .filter((song) => song.firstAired < song.lastAired)
    .toSorted(
      (a, b) =>
        daysBetween(b.firstAired, b.lastAired) - daysBetween(a.firstAired, a.lastAired) ||
        b.plays - a.plays ||
        a.recording.localeCompare(b.recording),
    )
    .slice(0, LISTED);
}

/** Airings by the decade their songs first came out, oldest first, gaps included. */
export function decades(songs: SongStat[]): Decade[] {
  const plays = new Map<number, number>();
  for (const song of songs) {
    const year = releaseYear(song);
    if (year === null) continue;
    const start = Math.floor(year / 10) * 10;
    plays.set(start, (plays.get(start) ?? 0) + song.plays);
  }
  if (plays.size === 0) return [];
  const starts = [...plays.keys()];
  const found: Decade[] = [];
  for (let start = Math.min(...starts); start <= Math.max(...starts); start += 10) {
    found.push({ start, plays: plays.get(start) ?? 0 });
  }
  return found;
}

/** The most played songs that first came out in the decade starting `start`. */
export function decadeSongs(songs: SongStat[], start: number, limit: number): SongStat[] {
  return songs
    .filter((song) => {
      const year = releaseYear(song);
      return year !== null && year >= start && year < start + 10;
    })
    .toSorted(byPlays)
    .slice(0, limit);
}

/** The release year half the airings are older than, of the songs whose year is known. */
export function typicalYear(songs: SongStat[]): number | null {
  return weightedMedian(
    songs.flatMap((song) => {
      const year = releaseYear(song);
      return year === null ? [] : [{ value: year, weight: song.plays }];
    }),
  );
}

/** The value at least half the weight is at or below, or null for none. */
export function weightedMedian(found: { value: number; weight: number }[]): number | null {
  const sorted = found.toSorted((a, b) => a.value - b.value);
  const half = sorted.reduce((sum, each) => sum + each.weight, 0) / 2;
  let seen = 0;
  for (const each of sorted) {
    seen += each.weight;
    if (seen >= half) return each.value;
  }
  return null;
}

/** The songs that first came out longest ago. */
export function oldest(songs: SongStat[]): SongStat[] {
  return songs
    .filter((song) => song.firstReleased)
    .toSorted(
      (a, b) =>
        (a.firstReleased ?? "").localeCompare(b.firstReleased ?? "") ||
        a.recording.localeCompare(b.recording),
    )
    .slice(0, LISTED);
}

/** The most aired values of a field, with their share of all airings. */
export function shares(
  songs: SongStat[],
  valuesOf: (song: SongStat) => readonly (string | null)[],
): Share[] {
  const all = airingsOf(songs);
  const plays = new Map<string, number>();
  for (const song of songs) {
    for (const value of new Set(valuesOf(song))) {
      if (value) plays.set(value, (plays.get(value) ?? 0) + song.plays);
    }
  }
  return [...plays]
    .map(([name, count]) => ({ key: name, name, plays: count, share: count / all }))
    .toSorted((a, b) => b.plays - a.plays || a.name.localeCompare(b.name, locale))
    .slice(0, LISTED);
}

/** Pairs of songs with how often `countOf` says each pair aired, kept only when both songs
 * are among `songs`. */
export function pairs<T extends SongPairing>(
  found: T[],
  songs: SongStat[],
  countOf: (pair: T) => number,
): [SongStat, SongStat, number][] {
  const byRecording = new Map(songs.map((song) => [song.recording, song]));
  return found
    .flatMap((pair) => {
      const a = byRecording.get(pair.first);
      const b = byRecording.get(pair.second);
      return a && b ? [[a, b, countOf(pair)] as [SongStat, SongStat, number]] : [];
    })
    .slice(0, LISTED);
}

/** Two songs by recording: aired together, or one after the other. */
type SongPairing = Pick<SongPair, "first" | "second">;

export function releaseYear(song: Pick<SongStat, "firstReleased">): number | null {
  const year = Number.parseInt(song.firstReleased?.slice(0, 4) ?? "", 10);
  return Number.isNaN(year) ? null : year;
}

/** The oldest and newest release years among `songs`, when any has one. */
export function yearSpan(songs: SongStat[]): { first: number; last: number } | null {
  const years = songs.flatMap((song) => releaseYear(song) ?? []);
  return years.length > 0 ? { first: Math.min(...years), last: Math.max(...years) } : null;
}

/** Most played first, then by title. */
export const byPlays = (a: SongStat, b: SongStat) =>
  b.plays - a.plays || a.title.localeCompare(b.title, locale);

export const airingsOf = (songs: { plays: number }[]) =>
  songs.reduce((sum, song) => sum + song.plays, 0);

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
