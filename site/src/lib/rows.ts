import type { EpisodeSummary } from "@/db/queries/episodes";
import type { CreditedArtist, SongSummary } from "@/db/queries/sql";
import { airDate } from "@/i18n/format";
import { artistPath, episodePath, hostName, showPath, songPath, webUrl } from "@/lib/urls";

export type NodeKind = "artist" | "song" | "episode";

/** One row of any list, with every text already formatted, so a server page and a client
 * drill-down draw it the same way without messages of their own. */
export interface ListRow {
  key: string;
  href: string;
  title: string;
  /** Shown where a ranking's number would be, e.g. a song's time in an episode. */
  lead?: string;
  artists?: { href: string; name: string }[];
  detailLink?: { href: string; text: string };
  detail?: string;
  count?: string;
  /** Artwork address; null draws the placeholder, absent draws no artwork. */
  image?: string | null;
  badge?: { text: string; variant: "outline" | "secondary" };
  listen?: { href: string; text: string; label: string };
  /** What the row opens to; `show` keeps its children to one show. */
  node?: { kind: NodeKind; id: number; show?: number };
}

type RowMessage =
  | "units.plays"
  | "units.songs"
  | "show.lastAired"
  | "song.guestMix"
  | "episode.notAnalysed"
  | "episode.incomplete"
  | "episode.listen"
  | "episode.listenTo";

export type Translate = (key: RowMessage, values?: Record<string, string | number>) => string;

export interface RowOptions {
  /** Keep what the row opens to within this show. */
  show?: number;
  lead?: string;
  detail?: string;
  /** Tells apart two rows of one song, e.g. two airings in one episode. */
  key?: string;
}

export function songRow(
  song: SongSummary & { plays?: number; lastAired?: string },
  t: Translate,
  options: RowOptions = {},
): ListRow {
  const linked = artistLinks(song.artists);
  return {
    key: options.key ?? `song-${song.trackId}`,
    href: songPath(song.trackId, song.songKey),
    title: song.title,
    lead: options.lead,
    artists: linked.length > 0 ? linked : undefined,
    detail: joined(
      linked.length > 0 ? undefined : song.artist,
      options.detail ??
        (song.lastAired ? t("show.lastAired", { date: airDate(song.lastAired) }) : undefined),
    ),
    count: song.plays === undefined ? undefined : t("units.plays", { count: song.plays }),
    image: song.coverUrl,
    node: { kind: "song", id: song.trackId, show: options.show },
  };
}

export const artistLinks = (artists: CreditedArtist[]) =>
  artists.map((artist) => ({ href: artistPath(artist.id, artist.nameKey), name: artist.name }));

export interface ArtistSummary {
  id: number;
  name: string;
  nameKey: string;
  plays: number;
  songs: number;
  lastAired?: string;
}

export function artistRow(
  artist: ArtistSummary,
  t: Translate,
  options: Pick<RowOptions, "show"> = {},
): ListRow {
  return {
    key: `artist-${artist.id}`,
    href: artistPath(artist.id, artist.nameKey),
    title: artist.name,
    detail: joined(
      t("units.songs", { count: artist.songs }),
      artist.lastAired ? t("show.lastAired", { date: airDate(artist.lastAired) }) : undefined,
    ),
    count: t("units.plays", { count: artist.plays }),
    node: { kind: "artist", id: artist.id, show: options.show },
  };
}

export interface EpisodeRowInput extends EpisodeSummary {
  plays?: number;
  showSlug?: string | null;
  showName?: string | null;
}

/** Titled by its air date (an episode's own title is often just the show's name). */
export function episodeRow(
  episode: EpisodeRowInput,
  t: Translate,
  options: RowOptions = {},
): ListRow {
  const date = airDate(episode.airDate);
  const listen = webUrl(episode.url);
  const { showSlug, showName } = episode;
  return {
    key: `episode-${episode.id}`,
    href: episodePath(episode.id, episode.airDate),
    title: date,
    detailLink: showSlug && showName ? { href: showPath(showSlug), text: showName } : undefined,
    detail: joined(
      showSlug === null ? t("song.guestMix") : undefined,
      options.detail ?? episode.title,
    ),
    count: episode.plays === undefined ? undefined : t("units.plays", { count: episode.plays }),
    image: episode.imageUrl,
    badge: !episode.analysed
      ? { text: t("episode.notAnalysed"), variant: "outline" }
      : episode.incomplete
        ? { text: t("episode.incomplete"), variant: "secondary" }
        : undefined,
    listen: listen
      ? {
          href: listen,
          text: t("episode.listen"),
          label: t("episode.listenTo", { date, host: hostName(listen) }),
        }
      : undefined,
    node: episode.analysed ? { kind: "episode", id: episode.id, show: options.show } : undefined,
  };
}

function joined(...parts: (string | undefined)[]): string | undefined {
  const present = parts.filter(Boolean);
  return present.length > 0 ? present.join(" · ") : undefined;
}
