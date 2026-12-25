import type { EpisodeWithShow } from "@/episode/queries";
import type { Translate } from "@/i18n/index";
import { episodeRow, type RowMessage } from "@/list/rows";
import { LIVE_PATH, SHOWS_PATH } from "@/shared/urls";
import { STATS_PATHS } from "@/stats/stats-query";

export const LATEST_EPISODE_COUNT = 8;

type HomeText = Translate<
  | RowMessage
  | "home.radioTitle"
  | "home.radioText"
  | "home.liveTitle"
  | "home.liveText"
  | "home.statsTitle"
  | "home.statsText"
>;

// / is indexed and in the sitemap and concert pages are not, so nothing here shows concert data.
export function homePageView(episodes: EpisodeWithShow[], t: HomeText) {
  return {
    empty: episodes.length === 0,
    rows: episodes.map((episode) => episodeRow(episode, t)),
    entries: [
      { key: "radio", href: SHOWS_PATH, title: t("home.radioTitle"), text: t("home.radioText") },
      { key: "live", href: LIVE_PATH, title: t("home.liveTitle"), text: t("home.liveText") },
      {
        key: "stats",
        href: STATS_PATHS.highlights,
        title: t("home.statsTitle"),
        text: t("home.statsText"),
      },
    ],
  };
}
