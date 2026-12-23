import type { FormerText } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import { placeOf } from "@/live/live-page.helpers";
import type { Concert, ConcertSong } from "@/live/queries";
import {
  artistPath,
  concertPath,
  concertRef,
  decoded,
  hostName,
  livePath,
  songPath,
  webUrl,
} from "@/shared/urls";

export type ConcertText = Translate<
  | "concert.title"
  | "concert.set"
  | "concert.encore"
  | "concert.tape"
  | "concert.cover"
  | "concert.unnamed"
  | "concert.with"
  | "concert.sourceOn"
>;

/** The addresses that have a page, so a concert links only to those. */
export interface Pages {
  songs: readonly string[];
  artists: readonly string[];
}

interface PageSets {
  songs: ReadonlySet<string>;
  artists: ReadonlySet<string>;
}

export interface ConcertSet {
  key: string;
  heading: string;
  /** The number of its first song, counting on from the sets before it. */
  start: number;
  rows: ListRow[];
}

export function concertSongRow(song: ConcertSong, pages: PageSets, t: ConcertText): ListRow {
  const songSlug = song.songSlug && pages.songs.has(song.songSlug) ? song.songSlug : null;
  const artistSlug =
    song.cover && song.artistSlug && pages.artists.has(song.artistSlug) ? song.artistSlug : null;
  return {
    key: `song-${song.position}`,
    href: songSlug ? songPath(songSlug) : undefined,
    title: song.title || t("concert.unnamed"),
    artists:
      artistSlug && song.artist ? [{ href: artistPath(artistSlug), name: song.artist }] : undefined,
    detail: joined(
      song.cover && !artistSlug ? (song.artist ?? undefined) : undefined,
      song.guest ? t("concert.with", { guest: song.guest }) : undefined,
      song.note ?? undefined,
    ),
    badge: song.tape
      ? { text: t("concert.tape"), variant: "secondary" }
      : song.cover
        ? { text: t("concert.cover"), variant: "outline" }
        : undefined,
  };
}

/** The songs by set, numbered straight through: a set's own name, else "Set 2" or "Encore",
 * the number shown only when there is more than one of its kind. */
export function concertSets(songs: ConcertSong[], pages: PageSets, t: ConcertText): ConcertSet[] {
  const parts = new Map<number, ConcertSong[]>();
  for (const song of songs) parts.set(song.setNumber, [...(parts.get(song.setNumber) ?? []), song]);
  const all = [...parts.values()];
  const mainSets = all.filter((part) => !part[0]?.encore).length;
  const encores = all.length - mainSets;
  let mainIndex = 0;
  let start = 1;
  return all.map((part) => {
    const first = part[0] as ConcertSong;
    if (!first.encore) mainIndex += 1;
    const heading =
      first.setName ??
      (first.encore
        ? t("concert.encore", { number: encores > 1 ? first.encore : 1 })
        : t("concert.set", { number: mainIndex }));
    const set = {
      key: `set-${first.setNumber}`,
      heading: mainSets > 1 || first.encore || first.setName ? heading : "",
      start,
      rows: part.map((song) => concertSongRow(song, pages, t)),
    };
    start += part.length;
    return set;
  });
}

export function concertPageView({
  concert,
  songs,
  pages,
  t,
  tc,
}: {
  concert: Concert;
  songs: ConcertSong[];
  pages: Pages;
  t: ConcertText;
  tc: FormerText;
}) {
  const place = placeOf(concert, tc) ?? concert.title;
  const source = webUrl(concert.url);
  return {
    title: t("concert.title", { band: concert.bandName, place: concert.venue ?? place }),
    band: { href: livePath(concert.artistSlug), name: concert.bandName },
    date: airDate(concert.date),
    place,
    tour: concert.tour,
    note: concert.note,
    source: source
      ? { href: source, label: t("concert.sourceOn", { host: hostName(source) }) }
      : null,
    noSongs: songs.length === 0,
    sets: concertSets(songs, { songs: new Set(pages.songs), artists: new Set(pages.artists) }, t),
  };
}

/** Where to send a request for a concert under any address but its own; undefined to serve it
 * as asked. */
export function concertRedirect(
  requested: { ref: string; concert: string },
  concert: Pick<Concert, "id" | "date" | "city" | "artistSlug">,
): string | undefined {
  const own =
    decoded(requested.ref) === concert.artistSlug &&
    decoded(requested.concert) === concertRef(concert.id, concert.date, concert.city);
  return own ? undefined : concertPath(concert.artistSlug, concert.id, concert.date, concert.city);
}
