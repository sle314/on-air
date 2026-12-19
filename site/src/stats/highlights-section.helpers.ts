import type { getTranslations } from "next-intl/server";
import { type FormerText, localCountryName } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import { artistPath } from "@/shared/urls";
import {
  agesByYear,
  episodeEndSongs,
  newcomers,
  type SongCountEntry,
  streaks,
} from "@/stats/airing-highlights";
import type { Figure } from "@/stats/highlight-layout.helpers";
import type { HighlightText, Opened } from "@/stats/highlight-lists.helpers";
import {
  catalogues,
  decades,
  evergreens,
  favourites,
  oldest,
  pairs,
  releaseYear,
  shares,
  totals,
  typicalYear,
} from "@/stats/highlights";
import { percentOf } from "@/stats/percent";
import type {
  ArtistStat,
  EpisodeLink,
  ScopeEpisode,
  SongEnds,
  SongPair,
  SongStat,
} from "@/stats/queries";

type FigureText = Awaited<ReturnType<typeof getTranslations<"highlights.figure">>>;
type UnitText = Translate<"plays" | "songs" | "episodes">;

const shown = <T>(found: T[]): T[] | null => (found.length > 0 ? found : null);

/** A chart over time needs two points before it shows a change. */
const charted = <T>(found: T[]): T[] | null => (found.length > 1 ? found : null);

export function highlightsView({
  songs,
  artists,
  together,
  episodes,
  inRange,
  links,
  ends,
  firstEver,
  t,
  tf,
  tu,
  tc,
}: {
  songs: SongStat[];
  artists: ArtistStat[];
  together: SongPair[];
  episodes: number;
  /** The analysed episodes of the range, which tell which episodes aired in a row. */
  inRange: ScopeEpisode[];
  links: EpisodeLink[];
  ends: SongEnds[];
  /** Each song's first airing over every date, by recording. */
  firstEver: ReadonlyMap<string, string>;
  t: HighlightText;
  tf: FigureText;
  tu: UnitText;
  tc: FormerText;
}) {
  const counted = totals(songs, artists);
  const year = typicalYear(songs);
  const newSongs = charted(newcomers(songs, firstEver));
  const ages = charted(agesByYear(links, inRange, songs));
  const songsOf = (artist: ArtistStat): Opened => ({
    title: t("panel.songsBy", { name: artist.name }),
    subject: { panel: "artist", id: artist.id },
  });
  const artistEntry = (artist: ArtistStat, value: string) => ({
    id: artist.id,
    href: artistPath(artist.slug),
    name: artist.name,
    value,
    opens: songsOf(artist),
  });
  const figures: Figure[] = [
    { label: tf("episodes"), value: tf("number", { value: episodes }) },
    { label: tf("airings"), value: tf("number", { value: counted.airings }) },
    { label: tf("songs"), value: tf("number", { value: counted.songs }) },
    { label: tf("artists"), value: tf("number", { value: counted.artists }) },
    ...(episodes > 0
      ? [{ label: tf("perEpisode"), value: tf("decimal", { value: counted.airings / episodes }) }]
      : []),
    ...(counted.songs > 0
      ? [
          {
            label: tf("songsOnce"),
            value: t("share", percentOf(counted.airedOnce / counted.songs)),
            note: tu("songs", { count: counted.airedOnce }),
          },
        ]
      : []),
    ...(counted.artists > 0
      ? [
          {
            label: tf("artistsOnce"),
            value: t("share", percentOf(counted.artistsOnce / counted.artists)),
            note: t("artistCount", { count: counted.artistsOnce }),
          },
        ]
      : []),
    ...(counted.countries > 0
      ? [{ label: tf("countries"), value: tf("number", { value: counted.countries }) }]
      : []),
    ...(counted.released
      ? [
          {
            label: tf("released"),
            value: tf("yearSpan", {
              first: String(counted.released.first),
              last: String(counted.released.last),
            }),
          },
        ]
      : []),
  ];
  return {
    figures,
    decades: shown(decades(songs)),
    typicalYear: year === null ? null : t("typicalYear", { year: String(year) }),
    favourites: shown(
      favourites(artists).map((artist) =>
        artistEntry(artist, t("playsOfSongs", { plays: artist.plays, songs: artist.songs })),
      ),
    ),
    catalogues: shown(
      catalogues(artists).map((artist) =>
        artistEntry(artist, tu("songs", { count: artist.songs })),
      ),
    ),
    oldest: shown(oldest(songs).map((song) => ({ song }))),
    oldestYear: ({ song }: { song: SongStat }) => String(releaseYear(song)),
    evergreens: shown(evergreens(songs)),
    playCount: (count: number) => tu("plays", { count }),
    pairs: shown(
      pairs(together, songs).map(([first, second, count]) => ({
        key: `${first.recording} ${second.recording}`,
        first,
        second,
        value: t("inEpisodes", { count }),
        opens: {
          title: t("panel.episodesWithBoth"),
          subject: { panel: "pair", rec: first.recording, with: second.recording },
        } satisfies Opened,
      })),
    ),
    openers: shown(episodeEndSongs(ends, songs, "opened")),
    closers: shown(episodeEndSongs(ends, songs, "closed")),
    episodeCount: ({ count }: SongCountEntry) => tu("episodes", { count }),
    streaks: shown(streaks(links, inRange, songs)),
    overTime: newSongs !== null || ages !== null,
    newcomers: newSongs,
    ages,
    countries: shown(
      shares(songs, (song) => song.countries.map((code) => localCountryName(code, tc))),
    ),
    genres: shown(shares(songs, (song) => [song.genre])),
    labels: shown(shares(songs, (song) => [song.label])),
  };
}

/** Each song's first airing, by recording. */
export const firstAirings = (songs: SongStat[]) =>
  new Map(songs.map((song) => [song.recording, song.firstAired]));
