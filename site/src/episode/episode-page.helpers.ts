import type { Episode, TracklistEntry } from "@/episode/queries";
import { airDate, duration } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { type RowMessage, tracklistRow } from "@/list/rows";
import { episodePath, episodeRef, hostName, showPath, webUrl } from "@/shared/urls";

export function episodePageView(
  episode: Episode,
  songs: TracklistEntry[],
  t: Translate<RowMessage>,
) {
  const source = webUrl(episode.url);
  const aired = airDate(episode.airDate);
  return {
    show:
      episode.showSlug && episode.showName
        ? { href: showPath(episode.showSlug), name: episode.showName }
        : null,
    aired,
    duration: duration(episode.durationS),
    listen: source
      ? { href: source, label: t("episode.listenTo", { date: aired, host: hostName(source) }) }
      : null,
    noSongs: songs.length === 0,
    songRows: songs.map((song) => tracklistRow(song, t)),
  };
}

/** Where to send a request for an episode made under any address but its own, so each
 * episode has one address to cache and to index; undefined when there is nothing to send. */
export function episodeRedirect(
  requestedRef: string,
  episode: Pick<Episode, "id" | "airDate"> | undefined,
): string | undefined {
  if (!episode || requestedRef === episodeRef(episode.id, episode.airDate)) return undefined;
  return episodePath(episode.id, episode.airDate);
}
