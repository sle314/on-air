import type { getTranslations } from "next-intl/server";
import { type FormerText, localCountryName } from "@/countries/names";
import { airDate, monthOfYear } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { releaseYear } from "@/shared/dates";
import { artistPath, episodePath } from "@/shared/urls";
import {
  agesByYear,
  episodeEndSongs,
  newcomers,
  type SongCountEntry,
  streaks,
} from "@/stats/airing-highlights";
import {
  type SeasonalSong,
  seasonalSongs,
  type WideEpisode,
  widestInCountries,
  widestInYears,
} from "@/stats/episode-highlights";
import { endPanel, songPanel, turnPanel } from "@/stats/highlight-cards.helpers";
import type { Figure } from "@/stats/highlight-layout.helpers";
import type { HighlightText, Opened } from "@/stats/highlight-lists.helpers";
import {
  catalogues,
  decades,
  evergreens,
  favourites,
  heardOnce,
  missing,
  oldest,
  pairs,
  type Share,
  shares,
  totals,
  typicalYear,
} from "@/stats/highlights";
import type { ShareField, SpreadField } from "@/stats/panel-request";
import { percentOf } from "@/stats/percent";
import type {
  ArtistStat,
  EpisodeLink,
  ScopeEpisode,
  SongEnds,
  SongPair,
  SongStat,
  SongTurn,
} from "@/stats/queries";

type FigureText = Awaited<ReturnType<typeof getTranslations<"highlights.figure">>>;
type UnitText = Translate<"plays" | "songs" | "episodes">;

const shown = <T>(found: T[]): T[] | null => (found.length > 0 ? found : null);

/** A chart over time needs two points before it shows a change. */
const charted = <T>(found: T[]): T[] | null => (found.length > 1 ? found : null);

/** The latest day a counted episode aired anything: with episodes picked, the latest of those. */
function latestCounted(links: EpisodeLink[], inRange: ScopeEpisode[]): string {
  const counted = new Set(links.map((link) => link.episode));
  return inRange.find((episode) => counted.has(episode.id))?.airDate ?? "";
}

export function highlightsView({
  songs,
  artistSongs,
  artists,
  together,
  inTurn,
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
  /** The songs artists are counted from, before the country filter. */
  artistSongs: SongStat[];
  artists: ArtistStat[];
  together: SongPair[];
  inTurn: SongTurn[];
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
      pairs(together, songs, (pair) => pair.episodes).map(([first, second, count]) => ({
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
    inTurn: shown(
      pairs(inTurn, songs, (turn) => turn.episodes).map(([first, second, count]) => ({
        key: `${first.recording} ${second.recording}`,
        first,
        second,
        value: tu("episodes", { count }),
        opens: turnPanel(first, second, t),
      })),
    ),
    missing: shown(
      missing(artists, latestCounted(links, inRange)).map((artist) =>
        artistEntry(artist, t("lastHeard", { date: airDate(artist.lastAired) })),
      ),
    ),
    heardOnce: shown(
      heardOnce(artists, artistSongs).map(({ artist, count }) =>
        artistEntry(artist, tu("songs", { count })),
      ),
    ),
    widestYears: shown(
      widestInYears(links, inRange, songs).map((wide) =>
        episodeEntry(
          wide,
          wide.years
            ? t("yearRange", { first: String(wide.years.first), last: String(wide.years.last) })
            : "",
          spreadPanel(wide, "years", t),
        ),
      ),
    ),
    widestCountries: shown(
      widestInCountries(links, inRange, songs).map((wide) =>
        episodeEntry(
          wide,
          t("countryCount", { count: wide.countries }),
          spreadPanel(wide, "countries", t),
        ),
      ),
    ),
    seasonal: shown(seasonalSongs(links, inRange, songs)),
    seasonMonth: ({ month }: SeasonalSong) => monthOfYear(month),
    openers: shown(episodeEndSongs(ends, songs, "opened")),
    closers: shown(episodeEndSongs(ends, songs, "closed")),
    episodeCount: ({ count }: SongCountEntry) => tu("episodes", { count }),
    songOpens: (song: SongStat) => songPanel(song, t),
    openerOpens: endPanel("opened", t),
    closerOpens: endPanel("closed", t),
    streaks: shown(streaks(links, inRange, songs)),
    overTime: newSongs !== null || ages !== null,
    newcomers: newSongs,
    ages,
    // By code, so a country's songs are asked for by it; named once counted.
    countries: shown(
      shares(songs, (song) => song.countries).map((share) => ({
        ...share,
        name: localCountryName(share.key, tc),
      })),
    ),
    genres: shown(shares(songs, (song) => [song.genre])),
    labels: shown(shares(songs, (song) => [song.label])),
    shareOpens:
      (of: ShareField) =>
      (share: Share): Opened => ({
        title: t("panel.share", { of, name: share.name }),
        subject: { panel: "share", of, name: share.key },
      }),
  };
}

/** An episode in a ranked list: its title linking to it, its air day, and `value`, which
 * opens its songs. */
const episodeEntry = ({ episode }: WideEpisode, value: string, opens: Opened) => ({
  key: episode.id,
  href: episodePath(episode.id, episode.airDate),
  title: episode.title,
  day: airDate(episode.airDate),
  value,
  opens,
});

const spreadPanel = ({ episode }: WideEpisode, of: SpreadField, t: HighlightText): Opened => ({
  title: t("panel.spread", { of }),
  subject: { panel: "spread", id: episode.id, of },
});

/** Each song's first airing, by recording. */
export const firstAirings = (songs: SongStat[]) =>
  new Map(songs.map((song) => [song.recording, song.firstAired]));
