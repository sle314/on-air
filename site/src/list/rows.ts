import { ANY_SONG, type ChildScope } from "@/db/scope";
import type { ArtistSummary, CreditedArtist, SongSummary, SongWithOptionalPlays } from "@/db/sql";
import type { EpisodeShow, EpisodeSummary } from "@/episode/queries";
import {
  artistFavorite,
  episodeFavorite,
  showFavorite,
  songFavorite,
} from "@/favorites/favorites.helpers";
import { airDate, approximateTime } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import type { NamedFavorite } from "@/marks/favorite-target";
import { artistPath, episodePath, hostName, showPath, songPath, webUrl } from "@/shared/urls";
import { showProgress } from "@/show/progress.helpers";
import type { ShowWithLastAired } from "@/show/queries";

export type NodeKind = "artist" | "song" | "episode" | "concert";

const OPENS_TO: Record<NodeKind, NodeKind> = {
  artist: "song",
  song: "episode",
  episode: "song",
  concert: "song",
};

/** Whether a row opens under the rows already open above it: only to something not yet shown,
 * so a song's episodes don't open back to songs. */
export const opensUnder = (kind: NodeKind, above: readonly NodeKind[]) =>
  !above.includes(OPENS_TO[kind]);

/** One row of any list, with every text already formatted, drawn by the client drill-down. Rows
 * are prerendered and served from a public cache, so nothing in one may be the visitor's own. */
export interface ListRow {
  key: string;
  /** Where the title links; a row of something with no page of its own has none. */
  href?: string;
  title: string;
  /** Where in an episode the row's song plays, e.g. "appears at ≈ 12:00". */
  at?: string;
  artists?: { href: string; name: string }[];
  detailLink?: { href: string; text: string };
  detail?: string;
  count?: string;
  /** Artwork address; null draws the placeholder, absent draws no artwork. */
  image?: string | null;
  /** The artwork is a photo of the artist, drawn round. */
  portrait?: boolean;
  /** The artwork is a band's logo, drawn whole on a plain backdrop. */
  logo?: boolean;
  badge?: { text: string; variant: "outline" | "secondary" };
  listen?: { href: string; text: string; label: string };
  /** What the row opens to; `scope` keeps its children to what the row was counted over. */
  node?: { kind: NodeKind; id: number; scope?: ChildScope };
  /** A concert a signed-in visitor can mark: its event id and how a screen reader names it.
   * `unmark` only on the visitor's own list, which is never cached. */
  concert?: { id: number; name: string; unmark?: true };
  /** What a signed-in visitor can star. `remove` only on the visitor's own list, which is
   * never cached. */
  favorite?: NamedFavorite & { remove?: true };
}

export type RowMessage =
  | "units.plays"
  | "units.songs"
  | "show.lastAired"
  | "show.lastPlayedLive"
  | "show.progress"
  | "song.guestMix"
  | "song.appearsAt"
  | "episode.notAnalysed"
  | "episode.incomplete"
  | "episode.listen"
  | "episode.listenTo"
  | "favorites.songName"
  | "favorites.episodeName";

type RowText = Translate<RowMessage>;

export interface RowOptions {
  /** The show a list is kept to, whose rows then needn't name it. */
  show?: number;
  /** What the row was counted over, to keep what it opens to the same; the show alone when
   * not given. */
  scope?: ChildScope;
  /** The show a list belongs to, whose name its episode titles needn't repeat. */
  showName?: string;
  at?: string;
  /** Tells apart two rows of one song, e.g. two airings in one episode. */
  key?: string;
}

export function songRow(
  song: SongWithOptionalPlays,
  t: RowText,
  options: RowOptions = {},
): ListRow {
  const linked = artistLinks(song.artists);
  return {
    key: options.key ?? `song-${song.trackId}`,
    href: songPath(song.slug),
    title: song.title,
    at: options.at,
    artists: linked.length > 0 ? linked : undefined,
    detail: joined(
      song.edition ?? undefined,
      linked.length > 0 ? undefined : song.artist,
      lastAiredText(song.lastAired, t),
      laterLivePlayText(song.lastPlayed, song.lastAired, t),
    ),
    count: song.plays === undefined ? undefined : t("units.plays", { count: song.plays }),
    image: song.coverUrl,
    logo: song.coverLogo,
    node: { kind: "song", id: song.trackId, scope: scopeOf(options) },
    favorite: songFavorite(song, t),
  };
}

/** A song of an episode's tracklist, with where in the episode it plays. */
export function tracklistRow(
  song: SongSummary & { startS: number },
  t: RowText,
  options: RowOptions = {},
): ListRow {
  return songRow(song, t, {
    ...options,
    at: t("song.appearsAt", { time: approximateTime(song.startS) }),
    key: `${song.startS}-${song.trackId}`,
  });
}

const artistLinks = (artists: CreditedArtist[]) =>
  artists.map((artist) => ({ href: artistPath(artist.slug), name: artist.name }));

export function artistRow(
  artist: ArtistSummary & { lastPlayed?: string },
  t: RowText,
  options: Pick<RowOptions, "show" | "scope"> = {},
): ListRow {
  return {
    key: `artist-${artist.id}`,
    href: artistPath(artist.slug),
    title: artist.name,
    image: artist.imageUrl,
    portrait: true,
    logo: artist.imageLogo,
    detail: joined(
      t("units.songs", { count: artist.songs }),
      lastAiredText(artist.lastAired, t),
      laterLivePlayText(artist.lastPlayed, artist.lastAired, t),
    ),
    count: t("units.plays", { count: artist.plays }),
    node: { kind: "artist", id: artist.id, scope: scopeOf(options) },
    favorite: artistFavorite(artist),
  };
}

export function showRow(show: ShowWithLastAired, t: RowText): ListRow {
  return {
    key: `show-${show.id}`,
    href: showPath(show.slug),
    title: show.name,
    image: show.imageUrl,
    detail: joined(showProgress(show, t), lastAiredText(show.lastAired, t)),
    favorite: showFavorite(show),
  };
}

export interface EpisodeRowInput extends EpisodeSummary, Partial<EpisodeShow> {
  plays?: number;
}

/** Titled by its air date (an episode's own title is often just the show's name). */
export function episodeRow(
  episode: EpisodeRowInput,
  t: RowText,
  options: RowOptions = {},
): ListRow {
  const date = airDate(episode.airDate);
  const listen = webUrl(episode.url);
  const { showSlug, showName } = episode;
  const show = options.showName ?? showName ?? undefined;
  return {
    key: `episode-${episode.id}`,
    href: episodePath(episode.id, episode.airDate),
    title: date,
    // A list kept to one show needn't name it on every row.
    detailLink:
      options.show === undefined && showSlug && showName
        ? { href: showPath(showSlug), text: showName }
        : undefined,
    detail: joined(showSlug === null ? t("song.guestMix") : undefined, episode.title),
    at: options.at,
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
    node: episode.analysed
      ? { kind: "episode", id: episode.id, scope: scopeOf(options) }
      : undefined,
    favorite: episodeFavorite({ id: episode.id, title: episode.title, show, date }, t),
  };
}

/** An episode a song aired in, with where in it the song plays. How often it played shows
 * only when more than once: a song is expected to play once per episode. */
export function airingRow(
  episode: EpisodeRowInput & { plays: number; firstS: number },
  t: RowText,
  options: RowOptions = {},
): ListRow {
  return episodeRow({ ...episode, plays: episode.plays > 1 ? episode.plays : undefined }, t, {
    ...options,
    at: t("song.appearsAt", { time: approximateTime(episode.firstS) }),
  });
}

const lastAiredText = (date: string | null | undefined, t: Translate<"show.lastAired">) =>
  date ? t("show.lastAired", { date: airDate(date) }) : undefined;

const laterLivePlayText = (
  lastPlayed: string | undefined,
  lastAired: string | null | undefined,
  t: Translate<"show.lastPlayedLive">,
) =>
  lastPlayed && (!lastAired || lastPlayed > lastAired)
    ? t("show.lastPlayedLive", { date: airDate(lastPlayed) })
    : undefined;

export function joined(...parts: (string | undefined)[]): string | undefined {
  const present = parts.filter(Boolean);
  return present.length > 0 ? present.join(" · ") : undefined;
}

const scopeOf = ({ scope, show }: RowOptions): ChildScope | undefined =>
  scope ?? (show === undefined ? undefined : { series: show, ...ANY_SONG });
