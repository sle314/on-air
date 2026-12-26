import type { FormerText } from "@/countries/names";
import type { EpisodeWithShow } from "@/episode/queries";
import type { SiteTotals } from "@/home/queries";
import { number } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { episodeRow, type RowMessage, songRow } from "@/list/rows";
import type { LiveText } from "@/live/concerts.helpers";
import { type BandTileText, bandTile } from "@/live/live-bands.helpers";
import { bandConcertRow } from "@/live/live-index-page.helpers";
import type { BandConcert, LiveSeries } from "@/live/queries";
import { LIVE_PATH, LIVE_STATS_PATH, SHOWS_PATH } from "@/shared/urls";
import { SONG_TABLE } from "@/show/table-specs";
import type { SongStat } from "@/stats/queries";
import { STATS_PATHS } from "@/stats/stats-query";

export const LATEST_EPISODE_COUNT = 5;
const LATEST_CONCERT_COUNT = 6;
const BAND_COUNT = 8;
const TOP_SONG_COUNT = 5;

type HomeText = LiveText &
  BandTileText &
  Translate<
    | RowMessage
    | "home.radioTitle"
    | "home.radioText"
    | "home.liveTitle"
    | "home.liveText"
    | "home.statsTitle"
    | "home.statsText"
    | "home.totals.concerts"
    | "home.totals.bands"
    | "home.totals.liveSongs"
    | "home.totals.shows"
    | "home.totals.episodes"
    | "home.totals.radioSongs"
  >;

/** The home page: Live first, with the newest concerts and the bands playing lately, then what
 * the radio aired most and its latest episodes, under how much the site holds. */
export function homePageView({
  totals,
  concerts,
  bands,
  songs,
  episodes,
  t,
  tc,
}: {
  totals: SiteTotals;
  concerts: BandConcert[];
  bands: LiveSeries[];
  songs: SongStat[];
  episodes: EpisodeWithShow[];
  t: HomeText;
  tc: FormerText;
}) {
  return {
    entries: [
      {
        key: "live",
        href: LIVE_PATH,
        title: t("home.liveTitle"),
        text: t("home.liveText"),
      },
      {
        key: "stats",
        href: LIVE_STATS_PATH,
        title: t("home.statsTitle"),
        text: t("home.statsText"),
      },
      { key: "radio", href: SHOWS_PATH, title: t("home.radioTitle"), text: t("home.radioText") },
    ] as const,
    totals: [
      {
        key: "concerts",
        value: number(totals.concerts),
        label: t("home.totals.concerts", { count: totals.concerts }),
      },
      {
        key: "bands",
        value: number(totals.bands),
        label: t("home.totals.bands", { count: totals.bands }),
      },
      {
        key: "liveSongs",
        value: number(totals.liveSongs),
        label: t("home.totals.liveSongs", { count: totals.liveSongs }),
      },
      {
        key: "shows",
        value: number(totals.shows),
        label: t("home.totals.shows", { count: totals.shows }),
      },
      {
        key: "episodes",
        value: number(totals.episodes),
        label: t("home.totals.episodes", { count: totals.episodes }),
      },
      {
        key: "radioSongs",
        value: number(totals.radioSongs),
        label: t("home.totals.radioSongs", { count: totals.radioSongs }),
      },
    ],
    concerts: concerts
      .slice(0, LATEST_CONCERT_COUNT)
      .map((concert) => bandConcertRow(concert, t, tc)),
    bands: bands.slice(0, BAND_COUNT).map((band) => bandTile(band, t)),
    songs: songs
      .toSorted(SONG_TABLE.order.plays)
      .slice(0, TOP_SONG_COUNT)
      .map((song) => songRow(song, t)),
    episodes: episodes.map((episode) => episodeRow(episode, t)),
    liveHref: LIVE_PATH,
    showsHref: SHOWS_PATH,
    statsHref: STATS_PATHS.highlights,
  };
}
