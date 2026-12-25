import { locale } from "@/i18n/index";
import { BAND_LISTED } from "@/live/band-highlights";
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
    )
    .slice(0, BAND_LISTED);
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
    .toSorted((a, b) => a.episodes - b.episodes || b.lastAired.localeCompare(a.lastAired))
    .slice(0, BAND_LISTED);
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
