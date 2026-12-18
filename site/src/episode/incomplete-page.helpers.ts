import type { IncompleteEpisode } from "@/episode/queries";
import { clock } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { episodeRow, joined, type RowMessage } from "@/list/rows";

type IncompleteText = Translate<
  RowMessage | "incomplete.uncheckedAt" | "incomplete.uncheckedCount"
>;

/** A run that didn't record where an episode's unchecked clips start leaves only their count. */
export function incompletePageView(episodes: IncompleteEpisode[], t: IncompleteText) {
  return {
    empty: episodes.length === 0,
    rows: episodes.map((episode) => {
      const row = episodeRow(episode, t);
      const unchecked =
        episode.failedAt.length > 0
          ? t("incomplete.uncheckedAt", { times: episode.failedAt.map(clock).join(", ") })
          : t("incomplete.uncheckedCount", { count: episode.failed });
      return { ...row, detail: joined(row.detail, unchecked) };
    }),
  };
}
