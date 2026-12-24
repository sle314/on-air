import type { Episode, TracklistEntry } from "@/episode/queries";
import { episodeFavoriteName } from "@/favorites/favorites.helpers";
import { airDate, duration } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { type RowMessage, tracklistRow } from "@/list/rows";
import {
  decoded,
  episodePath,
  episodeRef,
  hostName,
  parseRef,
  showPath,
  webUrl,
} from "@/shared/urls";

export function episodePageView(
  episode: Episode,
  songs: TracklistEntry[],
  t: Translate<RowMessage>,
) {
  const source = webUrl(episode.url);
  const aired = airDate(episode.airDate);
  return {
    favorite: { kind: "episode", ref: episode.id } as const,
    favoriteName: episodeFavoriteName(
      { title: episode.title, show: episode.showName, date: aired },
      t,
    ),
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

/** Where a request for `/episodes/<ref>` belongs; undefined to serve it as asked. */
export async function episodeAddressRedirect(
  ref: string,
  airDateOf: (id: number) => Promise<string | undefined>,
): Promise<string | undefined> {
  const segment = decoded(ref);
  if (segment.includes("/")) return undefined;
  const id = parseRef(segment)?.id;
  const date = id === undefined ? undefined : await airDateOf(id);
  return id === undefined || date === undefined
    ? undefined
    : episodeRedirect(segment, { id, airDate: date });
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
