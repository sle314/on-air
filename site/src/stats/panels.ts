import { type FormerText, localCountryName } from "@/countries/names";
import { airDate } from "@/i18n/format";
import { locale, type Translate } from "@/i18n/index";
import { tally } from "@/shared/count";
import { releaseYear } from "@/shared/dates";
import { episodePath, songPath } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { type AiredEpisode, type AiredIn, airedIn, sharedEpisodes } from "@/stats/aired-in";
import { streaks } from "@/stats/airing-highlights";
import { type Focus, songsByArtist } from "@/stats/focus";
import { byPlays, DECADE_SONGS, decadeSongs, LISTED } from "@/stats/highlights";
import { highlightsInput } from "@/stats/highlights-input";
import { firstAirings } from "@/stats/highlights-section.helpers";
import type { PanelRequest, ShareField } from "@/stats/panel-request";
import type { PanelRow } from "@/stats/panel-row";
import {
  type EpisodeLink,
  endedEpisodes,
  episodeLinks,
  type SongStat,
  songStats,
  turnEpisodes,
} from "@/stats/queries";
import { loadScope, loadStats, type QueryScope } from "@/stats/stats-data";

type PanelMessage = "units.plays" | "highlights.panel.times" | "highlights.ageShort";

/** The rows a highlights popover lists, counted as its page counts them, or null when its
 * show, artist or song isn't counted there. Subjects are checked against the page's cached
 * songs and artists, so a made-up one never reaches a query of its own. */
export async function panelRows(
  { subject, query }: PanelRequest,
  t: Translate<PanelMessage>,
  tc: FormerText,
): Promise<PanelRow[] | null> {
  const show = (await listShows()).find((each) => each.slug === query.show);
  if (!show) return null;
  const scope = await loadScope(show.id, query);
  const input = highlightsInput(await loadStats(scope));
  const { focus } = input.picked;
  const countedSongs = new Set(input.artistSongs.map((song) => song.recording));
  const songRows = (songs: SongStat[], byline: boolean) =>
    songs.map((song) => songRow(song, byline, t("units.plays", { count: song.plays })));
  const links = () => episodeLinks(scope.counted);
  switch (subject.panel) {
    case "artist": {
      if (!input.artists.some((artist) => artist.id === subject.id)) return null;
      return songRows(songsByArtist(input.artistSongs).get(subject.id) ?? [], false);
    }
    case "decade": {
      if (focus?.kind === "song") return null;
      return focus
        ? songRows(decadeSongs(focus.songs, subject.start, focus.songs.length), false)
        : songRows(decadeSongs(input.songs, subject.start, DECADE_SONGS), true);
    }
    case "song": {
      if (!countedSongs.has(subject.rec)) return null;
      const aired = await airedOf(scope);
      return episodeRows(aired.get(subject.rec) ?? [], true, t);
    }
    case "pair": {
      if (!countedSongs.has(subject.rec) || !countedSongs.has(subject.with)) return null;
      const aired = await airedOf(scope);
      return episodeRows(sharedEpisodes(aired, subject.rec, [subject.with]), false, t);
    }
    case "alongside": {
      if (!focus || !countedSongs.has(subject.rec)) return null;
      const focused =
        focus.kind === "artist"
          ? focus.songs.map((song) => song.recording)
          : [focus.song.recording];
      const aired = await airedOf(scope);
      return episodeRows(sharedEpisodes(aired, subject.rec, focused), false, t);
    }
    case "streak": {
      const song = input.artistSongs.find((each) => each.recording === subject.rec);
      if (!song) return null;
      const found = await links();
      const [run] = streaks(found, scope.inRange, [song]);
      const aired = airedIn(found, scope.inRange).get(song.recording) ?? [];
      return episodeRows(
        run ? aired.filter(({ airDate: day }) => day >= run.first && day <= run.last) : [],
        true,
        t,
      );
    }
    case "end": {
      if (!countedSongs.has(subject.rec)) return null;
      const [ended, aired] = await Promise.all([
        endedEpisodes(scope.counted, subject.rec, subject.side),
        airedOf(scope),
      ]);
      const ids = new Set(ended);
      return episodeRows(
        (aired.get(subject.rec) ?? []).filter(({ id }) => ids.has(id)),
        false,
        t,
      );
    }
    case "turn": {
      if (!countedSongs.has(subject.rec) || !countedSongs.has(subject.with)) return null;
      const [turns, aired] = await Promise.all([
        turnEpisodes(scope.counted, subject.rec, subject.with),
        airedOf(scope),
      ]);
      const times = new Map(turns.map(({ episode, count }) => [episode, count]));
      return episodeRows(
        (aired.get(subject.rec) ?? []).flatMap((episode) => {
          const count = times.get(episode.id);
          return count === undefined ? [] : [{ ...episode, plays: count }];
        }),
        true,
        t,
      );
    }
    case "year": {
      if (!focus) return null;
      const aired = await airedOf(scope);
      return episodeRows(airedInYear(aired, focusedRecordings(focus), subject.year), true, t);
    }
    case "share": {
      if (focus) return null;
      const kept = input.songs.filter((song) => holds(song, subject.of, subject.name));
      return songRows(kept.toSorted(byPlays).slice(0, LISTED), true);
    }
    case "month": {
      if (focus) return null;
      const firstEver = firstAirings(await songStats({ series: show.id }));
      return input.songs
        .filter(
          (song) =>
            song.firstAired.startsWith(subject.month) &&
            (firstEver.get(song.recording) ?? song.firstAired) === song.firstAired,
        )
        .toSorted((a, b) => a.firstAired.localeCompare(b.firstAired) || byTitle(a, b))
        .map((song) => songRow(song, true, airDate(song.firstAired)));
    }
    case "age": {
      if (focus) return null;
      return agedSongs(await links(), scope, input.songs, subject.year).map(({ song, age }) =>
        songRow(song, true, t("highlights.ageShort", { age })),
      );
    }
    case "spread": {
      if (focus) return null;
      if (!scope.inRange.some((episode) => episode.id === subject.id)) return null;
      const songs = songsIn(await links(), subject.id, input.songs);
      if (subject.of === "years") {
        return songs
          .flatMap((song) => {
            const year = releaseYear(song);
            return year === null ? [] : [{ song, year }];
          })
          .toSorted((a, b) => a.year - b.year || byTitle(a.song, b.song))
          .map(({ song, year }) => songRow(song, true, String(year)));
      }
      return songs
        .flatMap((song) => {
          const names = song.countries.map((code) => localCountryName(code, tc));
          return names.length === 0 ? [] : [{ song, names }];
        })
        .toSorted(
          (a, b) =>
            (a.names[0] ?? "").localeCompare(b.names[0] ?? "", locale) || byTitle(a.song, b.song),
        )
        .map(({ song, names }) => songRow(song, true, names.join(", ")));
    }
  }
}

const airedOf = async ({ counted, inRange }: QueryScope): Promise<AiredIn> =>
  airedIn(await episodeLinks(counted), inRange);

const byTitle = (a: SongStat, b: SongStat) => a.title.localeCompare(b.title, locale);

const focusedRecordings = (focus: Focus) =>
  focus.kind === "artist" ? focus.songs.map((song) => song.recording) : [focus.song.recording];

/** Whether a song is of the country (a code), genre or label a share names. */
function holds(song: SongStat, of: ShareField, name: string): boolean {
  if (of === "country") return song.countries.includes(name);
  return (of === "genre" ? song.genre : song.label) === name;
}

/** The episodes of `year` that any of `recordings` aired in, newest first, each with their
 * airings in it added up, as the year's bar counts them. */
function airedInYear(aired: AiredIn, recordings: string[], year: number): AiredEpisode[] {
  const found = new Map<number, AiredEpisode>();
  for (const recording of recordings) {
    for (const episode of aired.get(recording) ?? []) {
      if (!episode.airDate.startsWith(String(year))) continue;
      const sofar = found.get(episode.id);
      found.set(episode.id, { ...episode, plays: (sofar?.plays ?? 0) + episode.plays });
    }
  }
  return [...found.values()].toSorted((a, b) => b.airDate.localeCompare(a.airDate) || b.id - a.id);
}

/** The songs with a release year aired in `year`, the most aired that year first, each with
 * its age then, as the music's age counts them. */
function agedSongs(
  links: EpisodeLink[],
  { inRange }: QueryScope,
  songs: SongStat[],
  year: number,
): { song: SongStat; age: number }[] {
  const inYear = new Set(
    inRange.filter((episode) => episode.airDate.startsWith(String(year))).map(({ id }) => id),
  );
  const plays = new Map<string, number>();
  for (const link of links) {
    if (inYear.has(link.episode)) {
      tally(plays, link.recording, link.plays);
    }
  }
  return songs
    .flatMap((song) => {
      const released = releaseYear(song);
      const aired = plays.get(song.recording);
      // A catalogue can date only a later edition, which would make a song younger than zero.
      return released === null || aired === undefined
        ? []
        : [{ song, aired, age: Math.max(0, year - released) }];
    })
    .toSorted((a, b) => b.aired - a.aired || b.age - a.age || byTitle(a.song, b.song))
    .slice(0, LISTED);
}

/** The songs of `songs` aired in an episode. */
function songsIn(links: EpisodeLink[], episode: number, songs: SongStat[]): SongStat[] {
  const aired = new Set(
    links.filter((link) => link.episode === episode).map((link) => link.recording),
  );
  return songs.filter((song) => aired.has(song.recording));
}

const songRow = (song: SongStat, byline: boolean, value: string): PanelRow => ({
  key: song.recording,
  kind: "song",
  href: songPath(song.slug),
  text: song.title,
  byline: byline ? song.artist : undefined,
  value,
});

/** `withPlays` is false for episodes shared by several songs, where one song's plays would
 * mislead. */
const episodeRows = (
  episodes: AiredEpisode[],
  withPlays: boolean,
  t: Translate<PanelMessage>,
): PanelRow[] =>
  episodes.map((episode) => ({
    key: String(episode.id),
    kind: "episode",
    href: episodePath(episode.id, episode.airDate),
    text: airDate(episode.airDate),
    hint: episode.title,
    value:
      withPlays && episode.plays > 1
        ? t("highlights.panel.times", { count: episode.plays })
        : undefined,
  }));
