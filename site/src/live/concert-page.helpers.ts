import type { FormerText } from "@/countries/names";
import { songFavorite } from "@/favorites/favorites.helpers";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import { placeOf, spoken } from "@/live/live-page.helpers";
import type { Concert, ConcertSong } from "@/live/queries";
import { concertMarkLabels } from "@/marks/concert-mark.helpers";
import { artistPath, bandSongPath, concertPath, concertRef, decoded } from "@/shared/urls";

export type ConcertMessage =
  | "concert.set"
  | "concert.encore"
  | "concert.tape"
  | "concert.cover"
  | "concert.unnamed"
  | "concert.with";

type SongText = Translate<ConcertMessage | "favorites.songName">;

export type ConcertText = Translate<
  | ConcertMessage
  | "concert.title"
  | "marks.mark"
  | "marks.signIn"
  | "marks.failed"
  | "favorites.songName"
>;

/** The artists that have a page, so a concert links only to those; every named song has one. */
export interface Pages {
  artists: readonly string[];
}

export interface PageSets {
  artists: ReadonlySet<string>;
}

export interface ConcertSet {
  key: string;
  heading: string;
  /** The number of its first song, counting on from the sets before it. */
  start: number;
  rows: ListRow[];
}

/** A song as played at a concert, linking its page under the band when it counts. */
export function concertSongRow(
  song: ConcertSong,
  bandSlug: string,
  pages: PageSets,
  t: SongText,
): ListRow {
  // A tape, or a song nobody named, has no recording and so no page.
  const songSlug = song.tape ? null : song.songSlug;
  const artistSlug =
    song.cover && song.artistSlug && pages.artists.has(song.artistSlug) ? song.artistSlug : null;
  return {
    key: `song-${song.position}`,
    href: songSlug ? bandSongPath(bandSlug, songSlug) : undefined,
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
    favorite:
      songSlug && song.songTitle && song.songArtist
        ? songFavorite({ slug: songSlug, title: song.songTitle, artist: song.songArtist }, t)
        : undefined,
  };
}

/** The songs by set, numbered straight through: a set's own name, else "Set 2" or "Encore",
 * the number shown only when there is more than one of its kind. */
export function concertSets(
  songs: ConcertSong[],
  bandSlug: string,
  pages: PageSets,
  t: SongText,
): ConcertSet[] {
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
      rows: part.map((song) => concertSongRow(song, bandSlug, pages, t)),
    };
    start += part.length;
    return set;
  });
}

/** A concert's songs as one list, as it opens in place: each song after the first set says
 * which set it is in. */
export function concertSongRows(
  songs: ConcertSong[],
  bandSlug: string,
  pages: Pages,
  t: SongText,
): ListRow[] {
  return concertSets(songs, bandSlug, pageSets(pages), t).flatMap((set, index) =>
    set.rows.map((row) => (index > 0 && set.heading ? { ...row, at: set.heading } : row)),
  );
}

export const pageSets = (pages: Pages): PageSets => ({ artists: new Set(pages.artists) });

export function concertPageView({
  concert,
  songs,
  pages,
  t,
  tc,
  signIn,
}: {
  concert: Concert;
  songs: ConcertSong[];
  pages: Pages;
  t: ConcertText;
  tc: FormerText;
  /** Whether sign-in is configured, so visitors can mark the concert. */
  signIn: boolean;
}) {
  const place = placeOf(concert, tc) ?? concert.title;
  const date = airDate(concert.date);
  return {
    title: t("concert.title", { band: concert.bandName, place: concert.venue ?? place }),
    band: { href: artistPath(concert.artistSlug), name: concert.bandName },
    date,
    place,
    tour: concert.tour,
    note: concert.note,
    noSongs: songs.length === 0,
    sets: concertSets(songs, concert.artistSlug, pageSets(pages), t),
    mark: signIn ? { eventId: concert.id, labels: concertMarkLabels(t) } : null,
    favorite: {
      kind: "concert",
      ref: concert.id,
      name: spoken(concert.bandName, date, place),
    } as const,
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
