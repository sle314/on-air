import { locale } from "@/i18n/index";
import { tally } from "@/shared/count";
import { yearOf } from "@/shared/dates";
import { LISTED, releaseYear, weightedMedian } from "@/stats/highlights";
import type { EpisodeLink, ScopeEpisode, SongEnds, SongStat } from "@/stats/queries";

/** A song opening or closing this many episodes is a habit, not a chance. */
const ENDS_AT_LEAST = 2;

export interface SongCountEntry {
  song: SongStat;
  count: number;
}

export interface Streak {
  song: SongStat;
  /** How many episodes in a row it aired in. */
  episodes: number;
  /** The air days of the first and last of them. */
  first: string;
  last: string;
}

export interface MonthCount {
  /** "2026-01". */
  month: string;
  songs: number;
}

export interface YearAge {
  year: number;
  /** How old, in years, the typical song aired that year was: half the airings were older. */
  age: number;
}

/** The songs most often first (`opened`) or last (`closed`) in an episode, of `songs` only. */
export function episodeEndSongs(
  ends: SongEnds[],
  songs: SongStat[],
  side: "opened" | "closed",
): SongCountEntry[] {
  const byRecording = new Map(songs.map((song) => [song.recording, song]));
  return ends
    .flatMap((found) => {
      const song = byRecording.get(found.recording);
      const count = found[side];
      return song && count >= ENDS_AT_LEAST ? [{ song, count }] : [];
    })
    .toSorted(
      (a, b) =>
        b.count - a.count || b.song.plays - a.song.plays || byTitle(a.song.title, b.song.title),
    )
    .slice(0, LISTED);
}

/** Each song's longest run of episodes in a row, longest first, of runs of two or more.
 * Episodes are in a row when no other episode of `inRange` aired between them, so episodes
 * picked apart never make a run. */
export function streaks(
  links: EpisodeLink[],
  inRange: ScopeEpisode[],
  songs: SongStat[],
): Streak[] {
  const oldestFirst = inRange.toReversed();
  const position = new Map(oldestFirst.map((episode, index) => [episode.id, index]));
  const positions = new Map<string, number[]>();
  for (const link of links) {
    const at = position.get(link.episode);
    if (at === undefined) continue;
    const found = positions.get(link.recording) ?? [];
    found.push(at);
    positions.set(link.recording, found);
  }
  return songs
    .flatMap((song) => {
      const run = longestRun(positions.get(song.recording) ?? []);
      const first = oldestFirst[run.start]?.airDate;
      const last = oldestFirst[run.start + run.length - 1]?.airDate;
      return run.length >= 2 && first && last ? [{ song, episodes: run.length, first, last }] : [];
    })
    .toSorted(
      (a, b) =>
        b.episodes - a.episodes ||
        b.last.localeCompare(a.last) ||
        byTitle(a.song.title, b.song.title),
    )
    .slice(0, LISTED);
}

/** The longest stretch of consecutive numbers, the latest of equally long ones. */
function longestRun(found: number[]): { start: number; length: number } {
  const sorted = [...new Set(found)].toSorted((a, b) => a - b);
  let best = { start: 0, length: 0 };
  let start = 0;
  sorted.forEach((at, index) => {
    if (index > 0 && at !== (sorted[index - 1] ?? at) + 1) start = index;
    const length = index - start + 1;
    if (length >= best.length) best = { start: sorted[start] ?? at, length };
  });
  return best;
}

/** How many songs aired for the first time each month, oldest first, empty months included.
 * `firstEver` holds each song's first airing over every date, so a song that had aired
 * before the range or the picked episodes isn't new in them. */
export function newcomers(
  songs: SongStat[],
  firstEver: ReadonlyMap<string, string> = new Map(),
): MonthCount[] {
  const counts = new Map<string, number>();
  for (const song of songs) {
    if ((firstEver.get(song.recording) ?? song.firstAired) !== song.firstAired) continue;
    const month = song.firstAired.slice(0, 7);
    tally(counts, month);
  }
  const months = [...counts.keys()].toSorted();
  const first = months[0];
  const last = months.at(-1);
  if (first === undefined || last === undefined) return [];
  const found: MonthCount[] = [];
  for (let month = first; month <= last; month = nextMonth(month)) {
    found.push({ month, songs: counts.get(month) ?? 0 });
  }
  return found;
}

function nextMonth(month: string): string {
  const year = yearOf(month);
  const next = Number(month.slice(5, 7)) + 1;
  return next > 12 ? `${year + 1}-01` : `${year}-${String(next).padStart(2, "0")}`;
}

/** The typical age of the songs aired each year, of airings whose song has a release year;
 * years with none are left out rather than shown as new. */
export function agesByYear(
  links: EpisodeLink[],
  inRange: ScopeEpisode[],
  songs: SongStat[],
): YearAge[] {
  const airedIn = new Map(inRange.map((episode) => [episode.id, yearOf(episode.airDate)]));
  const released = new Map(
    songs.flatMap((song) => {
      const year = releaseYear(song);
      return year === null ? [] : [[song.recording, year] as const];
    }),
  );
  const ages = new Map<number, { value: number; weight: number }[]>();
  for (const link of links) {
    const year = airedIn.get(link.episode);
    const release = released.get(link.recording);
    if (year === undefined || release === undefined) continue;
    // A catalogue can date only a later edition, which would make a song younger than zero.
    const age = Math.max(0, year - release);
    const found = ages.get(year) ?? [];
    found.push({ value: age, weight: link.plays });
    ages.set(year, found);
  }
  return [...ages]
    .flatMap(([year, found]) => {
      const age = weightedMedian(found);
      return age === null ? [] : [{ year, age }];
    })
    .toSorted((a, b) => a.year - b.year);
}

const byTitle = (a: string, b: string) => a.localeCompare(b, locale);
