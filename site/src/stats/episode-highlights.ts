import { isFormerState } from "@/i18n/format";
import { locale } from "@/i18n/index";
import { LISTED, yearSpan } from "@/stats/highlights";
import type { EpisodeLink, ScopeEpisode, SongStat } from "@/stats/queries";

/** A song aired in fewer episodes than this has no season to speak of. */
const SEASONAL_EPISODES = 3;
/** The share of a song's airings one month of the year must hold for it to be seasonal. */
const SEASONAL_SHARE = 0.75;

export interface WideEpisode {
  episode: ScopeEpisode;
  /** The oldest and newest release years of its songs, when any has one. */
  years: { first: number; last: number } | null;
  /** How many of today's states its songs come from. */
  countries: number;
}

export interface SeasonalSong {
  song: SongStat;
  /** The month of the year it mostly airs in, 1 to 12. */
  month: number;
}

/** Each episode's spread: the years its songs came out over, and the states they come from.
 * Former states such as Yugoslavia count through today's, so they add no country of their own. */
function spreads(links: EpisodeLink[], inRange: ScopeEpisode[], songs: SongStat[]): WideEpisode[] {
  const byRecording = new Map(songs.map((song) => [song.recording, song]));
  const songsIn = new Map<number, SongStat[]>();
  for (const link of links) {
    const song = byRecording.get(link.recording);
    if (song) songsIn.set(link.episode, [...(songsIn.get(link.episode) ?? []), song]);
  }
  return inRange.flatMap((episode) => {
    const aired = songsIn.get(episode.id) ?? [];
    const states = new Set(aired.flatMap((song) => song.countries));
    return aired.length === 0
      ? []
      : [
          {
            episode,
            years: yearSpan(aired),
            countries: [...states].filter((code) => !isFormerState(code)).length,
          },
        ];
  });
}

/** Episodes whose songs came out over the most years, newest first among equals. */
export function widestInYears(
  links: EpisodeLink[],
  inRange: ScopeEpisode[],
  songs: SongStat[],
): WideEpisode[] {
  return spreads(links, inRange, songs)
    .filter((wide) => yearsOf(wide) > 0)
    .toSorted((a, b) => yearsOf(b) - yearsOf(a) || newestFirst(a, b))
    .slice(0, LISTED);
}

/** Episodes whose songs come from the most states, newest first among equals. */
export function widestInCountries(
  links: EpisodeLink[],
  inRange: ScopeEpisode[],
  songs: SongStat[],
): WideEpisode[] {
  return spreads(links, inRange, songs)
    .filter((wide) => wide.countries > 1)
    .toSorted((a, b) => b.countries - a.countries || newestFirst(a, b))
    .slice(0, LISTED);
}

/** Songs aired mostly in one month of the year, over more than one year: a Christmas song,
 * not one played a lot for a few weeks. The most aired first. */
export function seasonalSongs(
  links: EpisodeLink[],
  inRange: ScopeEpisode[],
  songs: SongStat[],
): SeasonalSong[] {
  const airedOn = new Map(inRange.map((episode) => [episode.id, episode.airDate]));
  const airings = new Map<string, string[]>();
  for (const link of links) {
    const day = airedOn.get(link.episode);
    if (day) airings.set(link.recording, [...(airings.get(link.recording) ?? []), day]);
  }
  return songs
    .flatMap((song) => {
      const days = airings.get(song.recording) ?? [];
      if (days.length < SEASONAL_EPISODES) return [];
      const months = new Map<number, string[]>();
      for (const day of days) {
        const month = Number(day.slice(5, 7));
        months.set(month, [...(months.get(month) ?? []), day]);
      }
      const [month, inMonth] = [...months].toSorted((a, b) => b[1].length - a[1].length)[0] ?? [
        0,
        [],
      ];
      // Years of that month only, so one season's run with a stray airing isn't seasonal.
      const years = new Set(inMonth.map((day) => day.slice(0, 4)));
      return inMonth.length / days.length >= SEASONAL_SHARE && years.size >= 2
        ? [{ song, month }]
        : [];
    })
    .toSorted(
      (a, b) =>
        b.song.episodes - a.song.episodes ||
        a.month - b.month ||
        a.song.title.localeCompare(b.song.title, locale),
    )
    .slice(0, LISTED);
}

const yearsOf = ({ years }: WideEpisode) => (years ? years.last - years.first : 0);

const newestFirst = (a: WideEpisode, b: WideEpisode) =>
  b.episode.airDate.localeCompare(a.episode.airDate) || b.episode.id - a.episode.id;
