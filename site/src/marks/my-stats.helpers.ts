import { locale } from "@/i18n/index";
import { BAND_LISTED } from "@/live/band-highlights";
import type { BandAlbum } from "@/live/queries";
import type { SeenBand } from "@/marks/my-concerts";
import type { SongStat } from "@/stats/queries";

/** A song heard at the visitor's concerts, and at how many of them. */
export interface Heard {
  song: SongStat;
  concerts: number;
}

/** Each song heard at the visitor's concerts, with how many of them it was played at; the
 * most first. A song counts once per concert, however often it was played there. */
export function heardSongs(seen: SeenBand, marked: Set<number>): Heard[] {
  const songs = new Map(seen.songs.map((song) => [song.recording, song]));
  const counts = new Map<string, Set<number>>();
  for (const play of seen.plays) {
    if (!marked.has(play.concert) || !songs.has(play.recording)) continue;
    const at = counts.get(play.recording) ?? new Set<number>();
    at.add(play.concert);
    counts.set(play.recording, at);
  }
  return [...counts]
    .flatMap(([recording, at]) => {
      const song = songs.get(recording);
      return song ? [{ song, concerts: at.size }] : [];
    })
    .toSorted(
      (a, b) =>
        b.concerts - a.concerts ||
        b.song.plays - a.song.plays ||
        a.song.title.localeCompare(b.song.title, locale),
    );
}

/** The band's songs the visitor never heard, those it plays at the most concerts first. */
export function stillToCatch(songs: SongStat[], heard: Set<string>): SongStat[] {
  return songs
    .filter((song) => !heard.has(song.recording))
    .toSorted(
      (a, b) =>
        b.episodes - a.episodes || b.plays - a.plays || a.title.localeCompare(b.title, locale),
    );
}

/** The songs heard at the fewest of the visitor's concerts, those the band plays most first;
 * none until two of their concerts have a setlist, as one makes every song heard once. */
export function leastHeard(heard: Heard[], knownConcerts: number): Heard[] {
  if (knownConcerts < 2) return [];
  return heard
    .toSorted(
      (a, b) =>
        a.concerts - b.concerts ||
        b.song.episodes - a.song.episodes ||
        a.song.title.localeCompare(b.song.title, locale),
    )
    .slice(0, BAND_LISTED);
}

/** At most how many of a band's concerts with a known setlist a rarity was played at: one in
 * twenty, and never fewer than one. */
export function rareLimit(knownConcerts: number): number {
  return Math.max(1, Math.floor(knownConcerts / 20));
}

/** The heard songs the band played at few of its concerts, the rarest first, then the latest. */
export function rarelyPlayed(songs: SongStat[], heard: Set<string>, limit: number): SongStat[] {
  return songs
    .filter((song) => song.episodes <= limit && heard.has(song.recording))
    .toSorted((a, b) => a.episodes - b.episodes || b.lastAired.localeCompare(a.lastAired));
}

/** A song caught at one of the visitor's concerts: a debut, a tour debut or a rarity. */
export interface Find {
  concert: number;
  recording: string;
}

/** Each of these songs at each of the visitor's concerts it was played at. */
export function findsHeard(
  plays: SeenBand["plays"],
  marked: Set<number>,
  recordings: Set<string>,
): Find[] {
  return plays.filter((play) => marked.has(play.concert) && recordings.has(play.recording));
}

/** A concert of the visitor's and how many rarities and debuts they caught there. */
export interface LuckyConcert<Concert> {
  concert: Concert;
  finds: number;
}

/** The visitor's concerts by how many songs were finds there, each song once however many
 * kinds of find it was, the most first, then the latest; only those with one, and none until
 * two of their concerts have a setlist. */
export function luckiest<Concert extends { id: number; date: string }>(
  concerts: Concert[],
  finds: Find[],
  knownConcerts: number,
): LuckyConcert<Concert>[] {
  if (knownConcerts < 2) return [];
  const songs = new Map<number, Set<string>>();
  for (const find of finds) {
    songs.set(find.concert, (songs.get(find.concert) ?? new Set()).add(find.recording));
  }
  return concerts
    .flatMap((concert) => {
      const count = songs.get(concert.id)?.size;
      return count ? [{ concert, finds: count }] : [];
    })
    .toSorted((a, b) => b.finds - a.finds || b.concert.date.localeCompare(a.concert.date))
    .slice(0, BAND_LISTED);
}

/** Two songs heard at the same concerts of the visitor's, and at how many. */
export interface Pair {
  first: SongStat;
  second: SongStat;
  concerts: number;
}

/** The pairs of songs heard together at the most of the visitor's concerts, at least two; the
 * pairs the band plays most first among equals. */
export function heardTogether(plays: SeenBand["plays"], marked: Set<number>, songs: SongStat[]) {
  const known = new Map(songs.map((song) => [song.recording, song]));
  const setlists = new Map<number, Set<string>>();
  for (const play of plays) {
    if (!marked.has(play.concert) || !known.has(play.recording)) continue;
    setlists.set(play.concert, (setlists.get(play.concert) ?? new Set()).add(play.recording));
  }
  const counts = new Map<string, number>();
  for (const setlist of setlists.values()) {
    const recordings = [...setlist].toSorted();
    recordings.forEach((first, index) => {
      for (const second of recordings.slice(index + 1)) {
        const key = `${first}\n${second}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    });
  }
  const pairs: Pair[] = [];
  for (const [key, concerts] of counts) {
    const [first, second] = key.split("\n").map((recording) => known.get(recording));
    if (concerts >= 2 && first && second) pairs.push({ first, second, concerts });
  }
  return pairs
    .toSorted(
      (a, b) =>
        b.concerts - a.concerts ||
        b.first.episodes + b.second.episodes - (a.first.episodes + a.second.episodes) ||
        a.first.title.localeCompare(b.first.title, locale) ||
        a.second.title.localeCompare(b.second.title, locale),
    )
    .slice(0, BAND_LISTED);
}

/** The songs heard at every one of the visitor's concerts with a setlist, once there are two. */
export function atEveryConcert(heard: Heard[], knownConcerts: number): Heard[] {
  return knownConcerts < 2 ? [] : heard.filter((found) => found.concerts === knownConcerts);
}

/** The longest stretch between two of the visitor's concerts in a row; null with fewer than two
 * days between any. */
export function longestWait(dates: string[]): { from: string; to: string } | null {
  const sorted = dates.toSorted();
  let longest: { from: string; to: string; days: number } | null = null;
  for (let index = 1; index < sorted.length; index++) {
    const from = sorted[index - 1] ?? "";
    const to = sorted[index] ?? "";
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    if (longest === null || days > longest.days) longest = { from, to, days };
  }
  return longest && longest.days > 0 ? { from: longest.from, to: longest.to } : null;
}

/** A stretch between two dates in the largest unit that reads well: days under two months,
 * whole calendar months under two years, else whole years. */
export function waitIn(wait: { from: string; to: string }): {
  unit: "days" | "months" | "years";
  count: number;
} {
  const [fromYear = 0, fromMonth = 0, fromDay = 0] = wait.from.split("-").map(Number);
  const [toYear = 0, toMonth = 0, toDay = 0] = wait.to.split("-").map(Number);
  const months = (toYear - fromYear) * 12 + toMonth - fromMonth - (toDay < fromDay ? 1 : 0);
  if (months < 2) {
    return { unit: "days", count: (Date.parse(wait.to) - Date.parse(wait.from)) / 86_400_000 };
  }
  return months < 24
    ? { unit: "months", count: months }
    : { unit: "years", count: Math.floor(months / 12) };
}

/** A tour the visitor saw, and at how many of their concerts. */
export interface TourSeen {
  name: string;
  concerts: number;
}

/** The tours of the visitor's concerts, the most seen first, then the latest. */
export function toursSeen(concerts: { tour: string | null; date: string }[]): TourSeen[] {
  const found = new Map<string, { concerts: number; last: string }>();
  for (const concert of concerts) {
    if (concert.tour === null) continue;
    const known = found.get(concert.tour);
    found.set(concert.tour, {
      concerts: (known?.concerts ?? 0) + 1,
      last: known && known.last > concert.date ? known.last : concert.date,
    });
  }
  return [...found]
    .toSorted(([, a], [, b]) => b.concerts - a.concerts || b.last.localeCompare(a.last))
    .map(([name, { concerts: count }]) => ({ name, concerts: count }))
    .slice(0, BAND_LISTED);
}

/** A year of the visitor's concerts, the bands they saw in it by how often, and how many. */
export interface YearSeen {
  year: number;
  bands: string[];
  concerts: number;
}

/** The visitor's concerts of every band by year, the latest year first; years with none left out. */
export function concertsByYear(concerts: { date: string; bandName: string }[]): YearSeen[] {
  const years = new Map<number, Map<string, number>>();
  for (const concert of concerts) {
    const year = Number(concert.date.slice(0, 4));
    const bands = years.get(year) ?? new Map<string, number>();
    bands.set(concert.bandName, (bands.get(concert.bandName) ?? 0) + 1);
    years.set(year, bands);
  }
  return [...years]
    .toSorted(([a], [b]) => b - a)
    .map(([year, bands]) => ({
      year,
      bands: [...bands]
        .toSorted(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB, locale))
        .map(([name]) => name),
      concerts: [...bands.values()].reduce((sum, count) => sum + count, 0),
    }));
}

/** Each album with songs, oldest first, with how many of them the visitor heard: a song counts
 * when any of the band's recordings of it was heard. */
export function albumsHeard(albums: BandAlbum[], heard: Set<string>) {
  return albums
    .filter((album) => album.songs.length > 0)
    .map((album) => ({
      album,
      heard: album.songs.filter((song) => song.recordings.some((r) => heard.has(r))).length,
    }));
}
