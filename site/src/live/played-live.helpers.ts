import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import type { LivePerformance } from "@/live/queries";
import { bandSongPath } from "@/shared/urls";

export type PlayedLiveText = Translate<"units.plays" | "units.concerts" | "live.lastPlayed">;

/** Each band's plays of a song, titled by the band on the song's page, or by the song with the
 * band beside it on its artist's; each opening the song under the band. */
export function playedLiveRows(
  found: LivePerformance[],
  title: "band" | "song",
  t: PlayedLiveText,
): ListRow[] {
  return found.map((performance) => playedLiveRow(performance, title, t));
}

export function playedLiveRow(
  performance: LivePerformance,
  title: "band" | "song",
  t: PlayedLiveText,
): ListRow {
  return {
    key: `${performance.artistSlug}|${performance.songSlug}`,
    href: bandSongPath(performance.artistSlug, performance.songSlug),
    title: title === "band" ? performance.bandName : performance.title,
    detail: joined(
      title === "song" ? performance.bandName : undefined,
      t("units.concerts", { count: performance.concerts }),
      t("live.lastPlayed", { date: airDate(performance.lastDate) }),
    ),
    count: t("units.plays", { count: performance.plays }),
  };
}
